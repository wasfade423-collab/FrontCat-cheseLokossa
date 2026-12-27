import QRCode from 'qrcode';
import { ApiClientError } from '../client';
import { assertRateLimit, RATE_LIMIT_CODE_MESSAGE } from '../rateLimit';
import { catechumeneDatesError, todayIso } from '../../utils/dates';
import { escapeHtml } from '../../utils/format';
import type {
	Catechumene,
	CodeVerification,
	DemandeDerogation,
	DirecteurPaiementsTotaux,
	Enrollment,
	InscriptionInput,
	InscriptionResult,
	LaunchYearResult,
	PaginatedResponse,
	Paiement,
	PaiementStatut,
	PaiementType,
	PaiementsDashboard,
	ReinscriptionInput,
	SecretaireDashboard,
	StatutPaiementFamille,
	Tarifs,
	UpdateCatechumeneIdentiteInput,
	User,
	Year
} from '../types';
import {
	getStoredEnrollments,
	hydrateEnrollment,
	saveDb,
	type DemoDb,
	type StoredEnrollment
} from './db';
import type { MockCtx } from './phase2';

function currentYear(db: DemoDb): Year {
	return (
		db.years.find((y) => y.statut === 'ouverte' || y.statut === 'en_deliberation') ??
		db.years.find((y) => y.statut === 'preparee') ??
		db.years[db.years.length - 1]!
	);
}

function yearPrefix(db: DemoDb, yearId: number): string {
	return db.years.find((y) => y.id === yearId)?.libelle.slice(0, 4) ?? '2026';
}

function pad(n: number, width = 6): string {
	return String(n).padStart(width, '0');
}

function randomSuffix(): string {
	const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
	const bytes = new Uint8Array(4);
	crypto.getRandomValues(bytes);
	return [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
}

function htmlBlob(title: string, body: string, extraCss = ''): Blob {
	const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
body{font-family:Georgia,serif;max-width:800px;margin:2rem auto;padding:1.25rem;color:#1B2430;background:#fff}
h1{color:#1F3A5F;margin:0 0 .25rem} .meta{color:#6B7280;font-size:0.9rem}
table{width:100%;border-collapse:collapse;margin:1rem 0} th,td{border:1px solid #d9d1c3;padding:.45rem .6rem;text-align:left}
.badge{display:inline-block;padding:.2rem .7rem;border-radius:999px;font-weight:700;background:#e7f4ee;color:#2e7d5b}
.print-btn{margin:1rem 0;padding:.6rem 1rem;background:#1F3A5F;color:#fff;border:0;border-radius:.6rem;cursor:pointer}
@media print { .print-btn{display:none} body{margin:0;max-width:none} }
${extraCss}
</style></head>
<body>
<button class="print-btn" onclick="window.print()">Imprimer / Enregistrer en PDF</button>
${body}
</body></html>`;
	return new Blob([html], { type: 'text/html' });
}

function formatFcfa(n: number): string {
	return `${Math.round(n).toLocaleString('fr-FR')} FCFA`;
}

function formatDateFr(iso?: string | null): string {
	if (!iso) return '—';
	const [y, m, d] = iso.slice(0, 10).split('-');
	if (!y || !m || !d) return iso;
	return `${d}/${m}/${y}`;
}

function receiptSiteLabel(siteNom?: string, estParoisse?: boolean): string {
	if (!siteNom || estParoisse || siteNom === 'Paroisse Saint-Joseph') {
		return 'Paroisse Saint-Joseph';
	}
	return `Paroisse Saint-Joseph · ${siteNom}`;
}

function labelMode(mode: string): string {
	if (mode === 'especes') return 'Espèces';
	if (mode === 'mobile_money') return 'Mobile money';
	if (mode === 'derogation') return 'Dérogation';
	return 'Autre';
}

function labelStatut(statut: string): string {
	if (statut === 'valide') return 'Validé';
	if (statut === 'en_attente') return 'En attente';
	if (statut === 'annule') return 'Annulé';
	return 'Échoué';
}

function refreshEffectifs(db: DemoDb): void {
	for (const cls of db.classes) {
		cls.effectif = getStoredEnrollments(db).filter(
			(e) => e.class_id === cls.id && e.statut === 'active'
		).length;
	}
}

function ensureTarifs(db: DemoDb, yearId: number): Tarifs {
	if (db.tarifs[yearId]) return db.tarifs[yearId]!;
	const prev = [...db.years].filter((y) => y.id !== yearId).sort((a, b) => b.id - a.id)[0];
	const prevTarifs = prev ? db.tarifs[prev.id] : undefined;
	db.tarifs[yearId] = {
		year_id: yearId,
		frais_inscription: prevTarifs?.frais_inscription ?? 5000,
		frais_carte: prevTarifs?.frais_carte ?? 1000,
		repris_de_year_id: prev?.id ?? null,
		repris_de_libelle: prev?.libelle ?? null
	};
	return db.tarifs[yearId]!;
}

function enrichPaiement(db: DemoDb, p: Paiement): Paiement {
	const cat = db.catechumenes.find((c) => c.id === p.catechumene_id);
	const site = db.sites.find((s) => s.id === p.site_id);
	const enr = getStoredEnrollments(db).find((e) => e.id === p.enrollment_id);
	const cls = enr ? db.classes.find((c) => c.id === enr.class_id) : undefined;
	return {
		...p,
		catechumene_nom: cat?.nom,
		catechumene_prenoms: cat?.prenoms,
		catechumene_identifiant: cat?.identifiant,
		site_nom: site?.nom,
		classe_nom: cls?.nom,
		annulation_secretaire_possible: p.statut === 'valide' && !hasPedagogy(db, p.enrollment_id)
	};
}

function publicPaiement(p: Paiement) {
	return {
		id: p.id,
		statut: p.statut,
		type: p.type,
		date_paiement: p.date_paiement,
		numero_recu: p.numero_recu,
		code_inscription: p.code_inscription,
		paye: p.statut === 'valide'
	};
}

function canSeeAmounts(role: User['role']): boolean {
	return role === 'secretaire' || role === 'cure' || role === 'admin';
}

function assertSecretaryOrCure(user: User): void {
	if (user.role !== 'secretaire' && user.role !== 'cure' && user.role !== 'admin') {
		throw new ApiClientError(403, 'Accès refusé');
	}
}

function findClass(db: DemoDb, yearId: number, siteId: number, levelId: number) {
	const cls = db.classes.find(
		(c) => c.year_id === yearId && c.site_id === siteId && c.level_id === levelId
	);
	if (!cls) throw new ApiClientError(422, 'Aucune classe pour ce site et ce niveau');
	return cls;
}

function hasPedagogy(db: DemoDb, enrollmentId: number): boolean {
	for (const items of Object.values(db.attendances)) {
		if (items.some((a) => a.enrollment_id === enrollmentId)) return true;
	}
	for (const items of Object.values(db.grades)) {
		if (items.some((g) => g.enrollment_id === enrollmentId && (g.absent || g.note !== null))) {
			return true;
		}
	}
	for (const items of Object.values(db.evenementPresences)) {
		if (items.some((p) => p.enrollment_id === enrollmentId)) return true;
	}
	for (const items of Object.values(db.repetitionPresences)) {
		if (items.some((p) => p.enrollment_id === enrollmentId)) return true;
	}
	return false;
}

function snapshotAmounts(
	tarifs: Tarifs,
	paye_inscription: boolean,
	paye_carte: boolean,
	mode: InscriptionInput['paiement']['mode']
) {
	if (mode === 'derogation') {
		return { montant_inscription: 0, montant_carte: 0, montant_total: 0 };
	}
	const montant_inscription = paye_inscription ? tarifs.frais_inscription : 0;
	const montant_carte = paye_carte ? tarifs.frais_carte : 0;
	return {
		montant_inscription,
		montant_carte,
		montant_total: montant_inscription + montant_carte
	};
}

function createPaiementRecord(
	db: DemoDb,
	user: User,
	enrollment: StoredEnrollment,
	opts: {
		type: PaiementType;
		statut: PaiementStatut;
		paye_inscription: boolean;
		paye_carte: boolean;
		mode: Paiement['mode'];
		date_paiement: string;
		motif?: string | null;
	}
): Paiement {
	const tarifs = ensureTarifs(db, enrollment.year_id);
	const amounts = snapshotAmounts(tarifs, opts.paye_inscription, opts.paye_carte, opts.mode);
	const id = db.nextIds.paiement++;
	const prefix = yearPrefix(db, enrollment.year_id);
	const paiement: Paiement = {
		id,
		type: opts.type,
		statut: opts.statut,
		source: 'secretariat',
		year_id: enrollment.year_id,
		site_id: enrollment.site_id,
		catechumene_id: enrollment.catechumene_id,
		enrollment_id: enrollment.id,
		paye_inscription: opts.paye_inscription,
		paye_carte: opts.paye_carte,
		...amounts,
		mode: opts.mode,
		date_paiement: opts.date_paiement,
		numero_recu: `REC-${prefix}-${pad(id)}`,
		code_inscription: `INS-${prefix}-${pad(id)}-${randomSuffix()}`,
		motif: opts.motif ?? null,
		enregistre_par: user.id,
		reference_externe: null
	};
	db.paiements.push(paiement);
	enrollment.paiement_id = paiement.id;
	return paiement;
}

function catechumeneAccount(db: DemoDb, cat: Catechumene): User | undefined {
	return db.users.find((u) => u.role === 'catechumene' && u.identifiant === cat.identifiant);
}

export function enrollmentVisibleTo(user: User, e: StoredEnrollment): boolean {
	if (user.role === 'catechiste' || user.role === 'responsable_local') {
		if (e.statut !== 'active') return false;
		if (user.role === 'catechiste' && user.class_id && e.class_id !== user.class_id) return false;
		if (user.role === 'responsable_local' && user.site_id && e.site_id !== user.site_id) return false;
	}
	return true;
}

export function createPhase3Api(ctx: MockCtx) {
	return {
		async getTarifs(yearId: number): Promise<Tarifs> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'cure' && user.role !== 'secretaire' && user.role !== 'admin') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			return { ...ensureTarifs(db, yearId) };
		},

		async updateTarifs(
			yearId: number,
			data: { frais_inscription: number; frais_carte: number }
		): Promise<Tarifs> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'cure') throw new ApiClientError(403, 'Seul le curé peut fixer les tarifs');
			if (data.frais_inscription < 0 || data.frais_carte < 0) {
				throw new ApiClientError(422, 'Les montants doivent être positifs');
			}
			const current = ensureTarifs(db, yearId);
			db.tarifs[yearId] = {
				...current,
				frais_inscription: Math.round(data.frais_inscription),
				frais_carte: Math.round(data.frais_carte)
			};
			ctx.audit(
				db,
				user,
				'tarifs.update',
				`année ${yearId}: inscription ${data.frais_inscription}, carte ${data.frais_carte}`
			);
			await saveDb();
			return { ...db.tarifs[yearId]! };
		},

		async createInscription(data: InscriptionInput): Promise<InscriptionResult> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'secretaire') {
				throw new ApiClientError(403, 'Action réservée au secrétariat');
			}
			const input = data.catechumene;
			if (!input.nom?.trim() || !input.prenoms?.trim() || !input.date_naissance) {
				throw new ApiClientError(422, 'Identité du catéchumène incomplète');
			}
			const datesError = catechumeneDatesError({
				date_naissance: input.date_naissance,
				date_bapteme: input.date_bapteme,
				est_baptise: input.est_baptise
			});
			if (datesError) throw new ApiClientError(422, datesError);
			const dup = db.catechumenes.find(
				(c) =>
					c.nom.toLowerCase() === input.nom.trim().toLowerCase() &&
					c.date_naissance === input.date_naissance
			);
			if (dup && !data.force) {
				throw new ApiClientError(409, 'Cette personne existe déjà. Voulez-vous la réinscrire ?', {
					nom: ['Doublon possible (même nom et date de naissance)']
				});
			}

			const year = currentYear(db);
			const cls = findClass(db, year.id, data.site_id, data.level_id);
			const derogation = data.paiement.mode === 'derogation';
			if (!derogation && !data.paiement.paye_inscription && !data.paiement.paye_carte) {
				throw new ApiClientError(422, 'Cochez au moins un objet de paiement');
			}

			const identifiant = `kt${String(db.nextIds.catechumene).padStart(3, '0')}`;
			const pwd = ctx.tempPassword();
			const catechumene: Catechumene = {
				id: db.nextIds.catechumene++,
				nom: input.nom.trim(),
				prenoms: input.prenoms.trim(),
				date_naissance: input.date_naissance,
				lieu_naissance: input.lieu_naissance,
				sexe: input.sexe,
				contact_tuteur: data.parent.telephone || data.parent.email || '—',
				email: data.parent.email,
				est_baptise: input.est_baptise,
				date_bapteme: input.date_bapteme ?? null,
				paroisse_bapteme: input.paroisse_bapteme ?? null,
				photo_url: input.photo ?? null,
				identifiant
			};
			db.catechumenes.push(catechumene);

			const settings = db.yearSettings[cls.year_id]?.find((s) => s.level_id === cls.level_id);
			const stored: StoredEnrollment = {
				id: db.nextIds.enrollment++,
				catechumene_id: catechumene.id,
				class_id: cls.id,
				year_id: cls.year_id,
				level_id: cls.level_id,
				site_id: cls.site_id,
				statut: derogation ? 'en_attente_paiement' : 'active',
				seuil_moyenne: settings?.seuil_moyenne ?? 10,
				seuil_presence: settings?.seuil_presence ?? 75,
				poids_mouvements: db.yearSettingsMeta[cls.year_id]?.poids_mouvements ?? 10,
				date_inscription: data.paiement.date_paiement || todayIso()
			};
			db.enrollments.push(stored);

			db.users.push({
				id: db.nextIds.user++,
				nom: catechumene.nom,
				prenoms: catechumene.prenoms,
				identifiant,
				email: data.parent.email,
				role: 'catechumene',
				site_id: cls.site_id,
				class_id: cls.id,
				must_change_password: true
			});
			db.passwords[identifiant] = pwd;

			let parentResult: InscriptionResult['parent'];
			let parentMdp: string | undefined;
			if (data.parent.parent_id) {
				const parent = db.users.find((u) => u.id === data.parent.parent_id && u.role === 'parent');
				if (!parent) throw new ApiClientError(404, 'Parent introuvable');
				if (
					!db.parentLinks.some(
						(l) => l.parent_id === parent.id && l.catechumene_id === catechumene.id
					)
				) {
					db.parentLinks.push({
						parent_id: parent.id,
						catechumene_id: catechumene.id,
						lien: data.parent.lien ?? 'tuteur'
					});
				}
				parentResult = { user: { ...parent } };
			} else if (data.parent.nom && data.parent.prenoms && data.parent.email) {
				const existing = db.users.find(
					(u) =>
						u.role === 'parent' &&
						u.email?.toLowerCase() === data.parent.email!.trim().toLowerCase()
				);
				if (existing) {
					db.parentLinks.push({
						parent_id: existing.id,
						catechumene_id: catechumene.id,
						lien: data.parent.lien ?? 'tuteur'
					});
					parentResult = { user: { ...existing } };
				} else {
					const pIdent = `par${String(db.nextIds.user).padStart(3, '0')}`;
					parentMdp = ctx.tempPassword();
					const parent: User = {
						id: db.nextIds.user++,
						nom: data.parent.nom.trim(),
						prenoms: data.parent.prenoms.trim(),
						identifiant: pIdent,
						email: data.parent.email.trim(),
						telephone: data.parent.telephone,
						role: 'parent',
						must_change_password: true,
						actif: true
					};
					db.users.push(parent);
					db.passwords[pIdent] = parentMdp;
					db.parentLinks.push({
						parent_id: parent.id,
						catechumene_id: catechumene.id,
						lien: data.parent.lien ?? 'tuteur'
					});
					parentResult = { user: { ...parent }, mot_de_passe_temporaire: parentMdp };
				}
			}

			const paiement = createPaiementRecord(db, user, stored, {
				type: derogation ? 'derogation' : 'inscription',
				statut: derogation ? 'en_attente' : 'valide',
				paye_inscription: data.paiement.paye_inscription,
				paye_carte: data.paiement.paye_carte,
				mode: data.paiement.mode,
				date_paiement: data.paiement.date_paiement
			});

			let demande: DemandeDerogation | undefined;
			if (derogation) {
				demande = {
					id: db.nextIds.derogation++,
					enrollment_id: stored.id,
					catechumene_nom: `${catechumene.prenoms} ${catechumene.nom}`,
					catechumene_prenoms: catechumene.prenoms,
					site_id: stored.site_id,
					site_nom: db.sites.find((s) => s.id === stored.site_id)?.nom,
					type: 'inscription',
					demandee_par: user.id,
					date_demande: data.paiement.date_paiement,
					statut: 'en_attente'
				};
				db.derogations.push(demande);
			}

			db.fichesAcces[paiement.id] = {
				catechumene_identifiant: identifiant,
				catechumene_mdp: pwd,
				parent_identifiant: parentResult?.user.identifiant,
				parent_mdp: parentMdp
			};

			refreshEffectifs(db);
			ctx.audit(db, user, 'inscription.create', `${identifiant} ${paiement.code_inscription}`);
			await saveDb();

			return {
				catechumene,
				enrollment: hydrateEnrollment(db, stored),
				paiement: enrichPaiement(db, paiement),
				mot_de_passe_temporaire: pwd,
				parent: parentResult,
				demande_derogation: demande
			};
		},

		async createReinscription(data: ReinscriptionInput): Promise<InscriptionResult> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'secretaire') {
				throw new ApiClientError(403, 'Action réservée au secrétariat');
			}
			const stored = getStoredEnrollments(db).find((e) => e.id === data.enrollment_id);
			if (!stored) throw new ApiClientError(404, 'Inscription introuvable');
			if (stored.statut !== 'en_attente_paiement') {
				throw new ApiClientError(422, 'Cette inscription n’est pas en attente de paiement');
			}
			const catechumene = db.catechumenes.find((c) => c.id === stored.catechumene_id);
			if (!catechumene) throw new ApiClientError(404, 'Catéchumène introuvable');
			const derogation = data.mode === 'derogation';
			if (!derogation && !data.paye_inscription && !data.paye_carte) {
				throw new ApiClientError(422, 'Cochez au moins un objet de paiement');
			}

			const paiement = createPaiementRecord(db, user, stored, {
				type: derogation ? 'derogation' : 'reinscription',
				statut: derogation ? 'en_attente' : 'valide',
				paye_inscription: data.paye_inscription,
				paye_carte: data.paye_carte,
				mode: data.mode,
				date_paiement: data.date_paiement
			});

			let demande: DemandeDerogation | undefined;
			if (derogation) {
				stored.statut = 'en_attente_paiement';
				demande = {
					id: db.nextIds.derogation++,
					enrollment_id: stored.id,
					catechumene_nom: `${catechumene.prenoms} ${catechumene.nom}`,
					catechumene_prenoms: catechumene.prenoms,
					site_id: stored.site_id,
					site_nom: db.sites.find((s) => s.id === stored.site_id)?.nom,
					type: 'reinscription',
					demandee_par: user.id,
					date_demande: data.date_paiement,
					statut: 'en_attente'
				};
				db.derogations.push(demande);
			} else {
				stored.statut = 'active';
				stored.date_inscription = data.date_paiement || todayIso();
				for (const d of db.derogations) {
					if (d.enrollment_id === stored.id && d.statut === 'en_attente') {
						d.statut = 'refusee';
						d.motif_decision = 'Paiement encaissé au secrétariat';
						d.decidee_par = user.id;
						d.date_decision = data.date_paiement;
					}
				}
				for (const p of db.paiements) {
					if (p.enrollment_id === stored.id && p.id !== paiement.id && p.statut === 'en_attente') {
						p.statut = 'annule';
						p.motif = 'Remplacé par un paiement au secrétariat';
					}
				}
			}

			const account = catechumeneAccount(db, catechumene);
			db.fichesAcces[paiement.id] = {
				catechumene_identifiant: catechumene.identifiant,
				catechumene_mdp: account ? '(inchangé)' : ''
			};

			refreshEffectifs(db);
			ctx.audit(db, user, 'reinscription.encaisser', paiement.code_inscription);
			await saveDb();
			return {
				catechumene: { ...catechumene },
				enrollment: hydrateEnrollment(db, stored),
				paiement: enrichPaiement(db, paiement),
				mot_de_passe_temporaire: '',
				demande_derogation: demande
			};
		},

		async searchCatechumenes(q: string): Promise<Catechumene[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'secretaire' && user.role !== 'cure' && user.role !== 'admin') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			const needle = q.toLowerCase().trim();
			return db.catechumenes
				.filter((c) => {
					if (!needle) return true;
					const hay = `${c.nom} ${c.prenoms} ${c.identifiant}`.toLowerCase();
					return hay.includes(needle);
				})
				.slice(0, 50)
				.map((c) => ({ ...c }));
		},

		async updateCatechumeneIdentite(
			id: number,
			data: UpdateCatechumeneIdentiteInput
		): Promise<Catechumene> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'secretaire' && user.role !== 'cure' && user.role !== 'admin') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			const c = db.catechumenes.find((x) => x.id === id);
			if (!c) throw new ApiClientError(404, 'Catéchumène introuvable');
			const touchesDates =
				data.date_naissance !== undefined ||
				data.date_bapteme !== undefined ||
				data.est_baptise !== undefined;
			if (touchesDates) {
				const datesError = catechumeneDatesError({
					date_naissance: data.date_naissance ?? c.date_naissance,
					date_bapteme: data.date_bapteme !== undefined ? data.date_bapteme : c.date_bapteme,
					est_baptise: data.est_baptise ?? c.est_baptise
				});
				if (datesError) throw new ApiClientError(422, datesError);
			}
			const before = `${c.prenoms} ${c.nom}`;
			if (data.nom !== undefined) c.nom = data.nom.trim();
			if (data.prenoms !== undefined) c.prenoms = data.prenoms.trim();
			if (data.date_naissance !== undefined) c.date_naissance = data.date_naissance;
			if (data.lieu_naissance !== undefined) c.lieu_naissance = data.lieu_naissance;
			if (data.sexe !== undefined) c.sexe = data.sexe;
			if (data.est_baptise !== undefined) c.est_baptise = data.est_baptise;
			if (data.date_bapteme !== undefined) c.date_bapteme = data.date_bapteme;
			if (data.paroisse_bapteme !== undefined) c.paroisse_bapteme = data.paroisse_bapteme;
			if (data.photo_url !== undefined) c.photo_url = data.photo_url;
			const account = catechumeneAccount(db, c);
			if (account) {
				account.nom = c.nom;
				account.prenoms = c.prenoms;
			}
			ctx.audit(db, user, 'catechumene.identite', `${before} → ${c.prenoms} ${c.nom}`);
			await saveDb();
			return { ...c };
		},

		async getPaiements(
			params: {
				year_id?: number;
				site_id?: number;
				statut?: PaiementStatut;
				type?: PaiementType;
				q?: string;
				page?: number;
				per_page?: number;
				from?: string;
				to?: string;
			} = {}
		): Promise<PaginatedResponse<Paiement>> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (!canSeeAmounts(user.role) && user.role !== 'directeur') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			if (user.role === 'directeur') {
				throw new ApiClientError(403, 'Le directeur ne voit que les totaux');
			}
			const page = params.page ?? 1;
			const per_page = params.per_page ?? 50;
			const q = params.q?.toLowerCase().trim();
			let list = db.paiements.filter((p) => {
				if (params.year_id !== undefined && p.year_id !== params.year_id) return false;
				if (params.site_id !== undefined && p.site_id !== params.site_id) return false;
				if (params.statut && p.statut !== params.statut) return false;
				if (params.type && p.type !== params.type) return false;
				if (params.from && p.date_paiement < params.from) return false;
				if (params.to && p.date_paiement > params.to) return false;
				if (q) {
					const cat = db.catechumenes.find((c) => c.id === p.catechumene_id);
					const hay =
						`${cat?.nom ?? ''} ${cat?.prenoms ?? ''} ${p.numero_recu} ${p.code_inscription}`.toLowerCase();
					if (!hay.includes(q)) return false;
				}
				return true;
			});
			list = [...list].sort((a, b) => b.id - a.id);
			const total = list.length;
			const start = (page - 1) * per_page;
			return {
				data: list.slice(start, start + per_page).map((p) => enrichPaiement(db, p)),
				meta: { page, per_page, total }
			};
		},

		async annulerPaiement(id: number, motif: string): Promise<Paiement> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'secretaire') throw new ApiClientError(403, 'Accès refusé');
			if (!motif?.trim()) {
				throw new ApiClientError(422, 'Motif obligatoire', { motif: ['Le motif est obligatoire'] });
			}
			const paiement = db.paiements.find((p) => p.id === id);
			if (!paiement) throw new ApiClientError(404, 'Paiement introuvable');
			if (paiement.statut === 'annule') throw new ApiClientError(422, 'Paiement déjà annulé');
			if (hasPedagogy(db, paiement.enrollment_id)) {
				throw new ApiClientError(
					422,
					'Annulation impossible : une présence ou une note a déjà été saisie. Demandez une correction au curé.'
				);
			}
			paiement.statut = 'annule';
			paiement.motif = motif.trim();
			const enr = getStoredEnrollments(db).find((e) => e.id === paiement.enrollment_id);
			if (enr && enr.statut === 'active') enr.statut = 'en_attente_paiement';
			refreshEffectifs(db);
			ctx.audit(db, user, 'paiement.annuler', `${paiement.numero_recu}: ${motif.trim()}`);
			await saveDb();
			return enrichPaiement(db, paiement);
		},

		async corrigerPaiementCure(id: number, motif: string): Promise<Paiement> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'cure') throw new ApiClientError(403, 'Seul le curé peut corriger');
			if (!motif?.trim()) {
				throw new ApiClientError(422, 'Motif obligatoire', { motif: ['Le motif est obligatoire'] });
			}
			const paiement = db.paiements.find((p) => p.id === id);
			if (!paiement) throw new ApiClientError(404, 'Paiement introuvable');
			paiement.statut = 'annule';
			paiement.motif = motif.trim();
			const enr = getStoredEnrollments(db).find((e) => e.id === paiement.enrollment_id);
			if (enr && enr.statut === 'active') enr.statut = 'en_attente_paiement';
			refreshEffectifs(db);
			ctx.audit(db, user, 'paiement.correction_cure', `${paiement.numero_recu}: ${motif.trim()}`);
			await saveDb();
			return enrichPaiement(db, paiement);
		},

		async downloadRecu(paiementId: number): Promise<Blob> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			const paiement = db.paiements.find((p) => p.id === paiementId);
			if (!paiement) throw new ApiClientError(404, 'Paiement introuvable');
			const cat = db.catechumenes.find((c) => c.id === paiement.catechumene_id);
			if (!cat) throw new ApiClientError(404, 'Catéchumène introuvable');
			const allowed =
				user.role === 'secretaire' ||
				user.role === 'cure' ||
				user.role === 'admin' ||
				(user.role === 'catechumene' && user.identifiant === cat.identifiant) ||
				(user.role === 'parent' &&
					db.parentLinks.some((l) => l.parent_id === user.id && l.catechumene_id === cat.id));
			if (!allowed) throw new ApiClientError(403, 'Accès refusé');
			if (user.role === 'catechiste' || user.role === 'responsable_local') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			const site = db.sites.find((s) => s.id === paiement.site_id);
			const year = db.years.find((y) => y.id === paiement.year_id);
			return htmlBlob(
				'Reçu de paiement',
				`<p class="meta">${escapeHtml(receiptSiteLabel(site?.nom, site?.est_paroisse))}</p>
				<h1>Reçu de paiement</h1>
				<p>N° ${escapeHtml(paiement.numero_recu)}</p>
				<p>Code d’inscription : <strong>${escapeHtml(paiement.code_inscription)}</strong></p>
				<p>${escapeHtml(cat.prenoms)} ${escapeHtml(cat.nom)} · ${escapeHtml(cat.identifiant)}</p>
				<p class="meta">Année ${escapeHtml(year?.libelle ?? '')} · ${escapeHtml(formatDateFr(paiement.date_paiement))}</p>
				<table>
					<tr><th>Inscription</th><td>${paiement.paye_inscription ? formatFcfa(paiement.montant_inscription) : '—'}</td></tr>
					<tr><th>Carte</th><td>${paiement.paye_carte ? formatFcfa(paiement.montant_carte) : '—'}</td></tr>
					<tr><th>Total</th><td><strong>${formatFcfa(paiement.montant_total)}</strong></td></tr>
					<tr><th>Mode</th><td>${escapeHtml(labelMode(paiement.mode))}</td></tr>
					<tr><th>Statut</th><td>${escapeHtml(labelStatut(paiement.statut))}</td></tr>
				</table>
				<p class="meta">Document généré en mode démo.</p>`
			);
		},

		async downloadFicheAcces(paiementId: number): Promise<Blob> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'secretaire' && user.role !== 'cure' && user.role !== 'admin') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			const paiement = db.paiements.find((p) => p.id === paiementId);
			if (!paiement) throw new ApiClientError(404, 'Paiement introuvable');
			const cat = db.catechumenes.find((c) => c.id === paiement.catechumene_id)!;
			const fiche = db.fichesAcces[paiement.id];
			return htmlBlob(
				'Fiche d’accès',
				`<p class="meta">Paroisse Saint-Joseph — à remettre à la famille</p>
				<h1>Fiche d’inscription</h1>
				<p>Reçu n° <strong>${escapeHtml(paiement.numero_recu)}</strong></p>
				<p>Code d’inscription : <strong>${escapeHtml(paiement.code_inscription)}</strong></p>
				<p>${escapeHtml(cat.prenoms)} ${escapeHtml(cat.nom)}</p>
				<h2>Identifiants catéchumène</h2>
				<p>Identifiant : <strong>${escapeHtml(fiche?.catechumene_identifiant ?? cat.identifiant)}</strong></p>
				<p>Mot de passe temporaire : <strong>${escapeHtml(fiche?.catechumene_mdp || 'voir le secrétariat')}</strong></p>
				${
					fiche?.parent_identifiant
						? `<h2>Identifiants parent</h2>
				<p>Identifiant : <strong>${escapeHtml(fiche.parent_identifiant)}</strong></p>
				<p>Mot de passe temporaire : <strong>${escapeHtml(fiche.parent_mdp || 'compte déjà existant')}</strong></p>`
						: ''
				}
				<p class="meta">Le code permet de prouver le paiement auprès du catéchiste ou du secrétariat.</p>`
			);
		},

		async verifyInscriptionCode(code: string): Promise<CodeVerification> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'catechiste' && user.role !== 'secretaire' && user.role !== 'cure') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			assertRateLimit(`verify-code:${user.id}`, RATE_LIMIT_CODE_MESSAGE);
			const needle = code.trim().toUpperCase();
			const paiement = db.paiements.find((p) => p.code_inscription.toUpperCase() === needle);
			if (!paiement || paiement.statut !== 'valide') {
				throw new ApiClientError(404, 'Code inconnu. Orientez la famille vers le secrétariat.');
			}
			const cat = db.catechumenes.find((c) => c.id === paiement.catechumene_id)!;
			const enr = getStoredEnrollments(db).find((e) => e.id === paiement.enrollment_id);
			const cls = enr ? db.classes.find((c) => c.id === enr.class_id) : undefined;
			return {
				paye: true,
				nom: `${cat.prenoms} ${cat.nom}`,
				classe: cls?.nom ?? '—',
				date: paiement.date_paiement
			};
		},

		async getDerogations(
			params: { statut?: DemandeDerogation['statut'] } = {}
		): Promise<DemandeDerogation[]> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'cure' && user.role !== 'secretaire' && user.role !== 'admin') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			return db.derogations
				.filter((d) => (params.statut ? d.statut === params.statut : true))
				.map((d) => ({ ...d }))
				.sort((a, b) => b.id - a.id);
		},

		async accorderDerogation(id: number, motif: string): Promise<DemandeDerogation> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'cure') throw new ApiClientError(403, 'Seul le curé peut accorder une dérogation');
			if (!motif?.trim()) {
				throw new ApiClientError(422, 'Motif obligatoire', { motif: ['Le motif est obligatoire'] });
			}
			const demande = db.derogations.find((d) => d.id === id);
			if (!demande) throw new ApiClientError(404, 'Demande introuvable');
			if (demande.statut !== 'en_attente') throw new ApiClientError(422, 'Demande déjà traitée');
			const enr = getStoredEnrollments(db).find((e) => e.id === demande.enrollment_id);
			if (!enr) throw new ApiClientError(404, 'Inscription introuvable');
			demande.statut = 'accordee';
			demande.motif_decision = motif.trim();
			demande.decidee_par = user.id;
			demande.date_decision = new Date().toISOString().slice(0, 10);
			enr.statut = 'active';
			enr.date_inscription = demande.date_decision;
			const pending = db.paiements.find(
				(p) => p.enrollment_id === enr.id && p.statut === 'en_attente' && p.mode === 'derogation'
			);
			if (pending) {
				pending.statut = 'valide';
				pending.type = 'derogation';
				pending.montant_inscription = 0;
				pending.montant_carte = 0;
				pending.montant_total = 0;
				pending.motif = motif.trim();
			} else {
				createPaiementRecord(db, user, enr, {
					type: 'derogation',
					statut: 'valide',
					paye_inscription: true,
					paye_carte: true,
					mode: 'derogation',
					date_paiement: demande.date_decision,
					motif: motif.trim()
				});
			}
			refreshEffectifs(db);
			ctx.audit(db, user, 'derogation.accorder', `${demande.catechumene_nom}: ${motif.trim()}`);
			await saveDb();
			return { ...demande };
		},

		async refuserDerogation(id: number, motif: string): Promise<DemandeDerogation> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'cure') throw new ApiClientError(403, 'Seul le curé peut refuser une dérogation');
			if (!motif?.trim()) {
				throw new ApiClientError(422, 'Motif obligatoire', { motif: ['Le motif est obligatoire'] });
			}
			const demande = db.derogations.find((d) => d.id === id);
			if (!demande) throw new ApiClientError(404, 'Demande introuvable');
			if (demande.statut !== 'en_attente') throw new ApiClientError(422, 'Demande déjà traitée');
			demande.statut = 'refusee';
			demande.motif_decision = motif.trim();
			demande.decidee_par = user.id;
			demande.date_decision = new Date().toISOString().slice(0, 10);
			const pending = db.paiements.find(
				(p) => p.enrollment_id === demande.enrollment_id && p.statut === 'en_attente'
			);
			if (pending) {
				pending.statut = 'echoue';
				pending.motif = motif.trim();
			}
			ctx.audit(db, user, 'derogation.refuser', `${demande.catechumene_nom}: ${motif.trim()}`);
			await saveDb();
			return { ...demande };
		},

		async getPaiementsDashboard(): Promise<PaiementsDashboard> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			assertSecretaryOrCure(user);
			const year = currentYear(db);
			const valides = db.paiements.filter((p) => p.year_id === year.id && p.statut === 'valide');
			const par_site = db.sites.map((site) => {
				const rows = valides.filter((p) => p.site_id === site.id);
				return {
					site_id: site.id,
					nom: site.nom,
					total: rows.reduce((s, p) => s + p.montant_total, 0),
					nombre: rows.length
				};
			});
			const types: PaiementType[] = ['inscription', 'reinscription', 'derogation'];
			return {
				encaisse_total: valides.reduce((s, p) => s + p.montant_total, 0),
				par_site,
				par_type: types.map((type) => {
					const rows = valides.filter((p) => p.type === type);
					return { type, total: rows.reduce((s, p) => s + p.montant_total, 0), nombre: rows.length };
				}),
				nb_derogations: db.derogations.filter((d) => d.statut === 'en_attente').length,
				reinscriptions_en_attente: getStoredEnrollments(db).filter(
					(e) => e.statut === 'en_attente_paiement'
				).length
			};
		},

		async getDirecteurPaiementsTotaux(): Promise<DirecteurPaiementsTotaux> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'directeur' && user.role !== 'cure' && user.role !== 'admin') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			const year = currentYear(db);
			const valides = db.paiements.filter((p) => p.year_id === year.id && p.statut === 'valide');
			return {
				encaisse_total: valides.reduce((s, p) => s + p.montant_total, 0),
				nombre_paiements: valides.length,
				nb_derogations: db.derogations.filter((d) => d.statut === 'accordee').length,
				reinscriptions_en_attente: getStoredEnrollments(db).filter(
					(e) => e.statut === 'en_attente_paiement'
				).length
			};
		},

		async exportPaiementsCsv(params: { year_id?: number; site_id?: number } = {}): Promise<Blob> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			assertSecretaryOrCure(user);
			const rows = db.paiements.filter((p) => {
				if (params.year_id !== undefined && p.year_id !== params.year_id) return false;
				if (params.site_id !== undefined && p.site_id !== params.site_id) return false;
				return true;
			});
			const header =
				'id;numero_recu;code;type;statut;date;site;nom;prenoms;inscription;carte;total;mode\n';
			const lines = rows
				.map((p) => {
					const cat = db.catechumenes.find((c) => c.id === p.catechumene_id);
					const site = db.sites.find((s) => s.id === p.site_id);
					return `${p.id};${p.numero_recu};${p.code_inscription};${p.type};${p.statut};${p.date_paiement};${site?.nom ?? ''};${cat?.nom ?? ''};${cat?.prenoms ?? ''};${p.montant_inscription};${p.montant_carte};${p.montant_total};${p.mode}`;
				})
				.join('\n');
			return new Blob([header + lines], { type: 'text/csv;charset=utf-8' });
		},

		async exportDerogationsCsv(): Promise<Blob> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'cure' && user.role !== 'secretaire' && user.role !== 'admin') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			const header = 'id;catechumene;site;type;statut;date_demande;motif\n';
			const lines = db.derogations
				.map(
					(d) =>
						`${d.id};${d.catechumene_nom};${d.site_nom ?? ''};${d.type};${d.statut};${d.date_demande};${d.motif_decision ?? ''}`
				)
				.join('\n');
			return new Blob([header + lines], { type: 'text/csv;charset=utf-8' });
		},

		async getSecretaireDashboard(): Promise<SecretaireDashboard> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'secretaire') throw new ApiClientError(403, 'Accès refusé');
			const year = currentYear(db);
			const today = new Date().toISOString().slice(0, 10);
			const weekAgo = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
			const valides = db.paiements.filter((p) => p.statut === 'valide' && p.year_id === year.id);
			const pending = getStoredEnrollments(db).filter((e) => e.statut === 'en_attente_paiement');
			return {
				encaisse_jour: valides
					.filter((p) => p.date_paiement === today)
					.reduce((s, p) => s + p.montant_total, 0),
				encaisse_semaine: valides
					.filter((p) => p.date_paiement >= weekAgo && p.date_paiement <= today)
					.reduce((s, p) => s + p.montant_total, 0),
				encaisse_annee: valides.reduce((s, p) => s + p.montant_total, 0),
				nb_inscriptions: getStoredEnrollments(db).filter(
					(e) => e.year_id === year.id && (e.statut === 'active' || e.statut === 'en_attente_paiement')
				).length,
				reinscriptions_en_attente: pending.length,
				file_reinscriptions: pending.slice(0, 8).map((e) => hydrateEnrollment(db, e)),
				dernieres_inscriptions: [...db.paiements]
					.filter((p) => p.statut === 'valide')
					.sort((a, b) => b.id - a.id)
					.slice(0, 8)
					.map((p) => enrichPaiement(db, p))
			};
		},

		async getStatutPaiement(catechumeneId?: number): Promise<StatutPaiementFamille> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			let cat: Catechumene | undefined;
			if (user.role === 'catechumene') {
				cat = db.catechumenes.find((c) => c.identifiant === user.identifiant);
			} else if (user.role === 'parent') {
				if (!catechumeneId) throw new ApiClientError(422, 'Enfant requis');
				const linked = db.parentLinks.some(
					(l) => l.parent_id === user.id && l.catechumene_id === catechumeneId
				);
				if (!linked) throw new ApiClientError(403, 'Accès refusé');
				cat = db.catechumenes.find((c) => c.id === catechumeneId);
			} else if (
				user.role === 'secretaire' ||
				user.role === 'cure' ||
				user.role === 'admin'
			) {
				if (!catechumeneId) throw new ApiClientError(422, 'Catéchumène requis');
				cat = db.catechumenes.find((c) => c.id === catechumeneId);
			} else {
				throw new ApiClientError(403, 'Accès refusé');
			}
			if (!cat) throw new ApiClientError(404, 'Catéchumène introuvable');
			const year = currentYear(db);
			const enr =
				getStoredEnrollments(db).find((e) => e.catechumene_id === cat!.id && e.year_id === year.id) ??
				getStoredEnrollments(db).find((e) => e.catechumene_id === cat!.id);
			if (!enr) throw new ApiClientError(404, 'Inscription introuvable');
			const paiement = enr.paiement_id
				? db.paiements.find((p) => p.id === enr.paiement_id)
				: [...db.paiements].reverse().find((p) => p.enrollment_id === enr.id);
			return {
				paye: enr.statut === 'active' && paiement?.statut === 'valide',
				statut_inscription: enr.statut,
				date_paiement: paiement?.date_paiement ?? null,
				paiement_id: paiement?.id ?? null,
				numero_recu: paiement?.numero_recu ?? null,
				code_inscription: paiement?.statut === 'valide' ? paiement.code_inscription : null
			};
		},

		async downloadCarte(catechumeneId: number): Promise<Blob> {
			await ctx.delay();
			const db = await ctx.ready();
			const user = ctx.requireUser(db);
			if (user.role !== 'secretaire' && user.role !== 'cure' && user.role !== 'admin') {
				throw new ApiClientError(403, 'Accès refusé');
			}
			const cat = db.catechumenes.find((c) => c.id === catechumeneId);
			if (!cat) throw new ApiClientError(404, 'Catéchumène introuvable');
			const year = currentYear(db);
			const enr = getStoredEnrollments(db).find(
				(e) => e.catechumene_id === cat.id && e.year_id === year.id
			);
			const paiement = enr?.paiement_id ? db.paiements.find((p) => p.id === enr.paiement_id) : undefined;
			if (!paiement?.paye_carte || paiement.statut !== 'valide') {
				throw new ApiClientError(422, 'La carte n’est disponible que si les frais de carte ont été réglés');
			}
			const cls = enr ? db.classes.find((c) => c.id === enr.class_id) : undefined;
			const site = enr ? db.sites.find((s) => s.id === enr.site_id) : undefined;
			const initials = `${cat.prenoms.charAt(0)}${cat.nom.charAt(0)}`.toUpperCase();
			const qr = await QRCode.toString(cat.identifiant, { type: 'svg', margin: 1, width: 120 });
			return htmlBlob(
				'Carte du catéchumène',
				`<div class="carte">
					<div class="photo">${
						cat.photo_url
							? `<img src="${escapeHtml(cat.photo_url)}" alt="" />`
							: `<span>${escapeHtml(initials)}</span>`
					}</div>
					<div>
						<p class="meta">Paroisse Saint-Joseph</p>
						<h1>${escapeHtml(cat.prenoms)} ${escapeHtml(cat.nom)}</h1>
						<p>${escapeHtml(cat.identifiant)}</p>
						<p>${escapeHtml(cls?.nom ?? '')}</p>
						<p>${escapeHtml(site?.nom ?? '')} · ${escapeHtml(year.libelle)}</p>
					</div>
					<div class="qr">${qr}</div>
				</div>`,
				`.carte{display:flex;gap:1rem;align-items:center;border:2px solid #1F3A5F;border-radius:1rem;padding:1rem}
				.photo{width:88px;height:88px;border-radius:12px;background:#1F3A5F;color:#fff;display:flex;align-items:center;justify-content:center;font-size:1.6rem;overflow:hidden}
				.photo img{width:100%;height:100%;object-fit:cover} .qr{width:120px;height:120px}`
			);
		}
	};
}

export function launchYearPaymentRecap(db: DemoDb, yearId: number): Omit<LaunchYearResult, 'year'> {
	const list = getStoredEnrollments(db).filter((e) => e.year_id === yearId);
	return {
		reinscriptions_payees: list.filter((e) => e.statut === 'active').length,
		reinscriptions_en_attente: list.filter((e) => e.statut === 'en_attente_paiement').length
	};
}

export { publicPaiement, ensureTarifs };
