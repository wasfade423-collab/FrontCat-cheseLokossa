import type { Catechumene, DemandeDerogation, Paiement, User } from '../types';
import type { DemoDb, StoredEnrollment } from './db';

function pad(n: number, width = 2): string {
	return String(n).padStart(width, '0');
}

function suffix(rand: () => number): string {
	const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
	let out = '';
	for (let i = 0; i < 4; i++) out += alphabet[Math.floor(rand() * alphabet.length)]!;
	return out;
}

function refreshEffectifs(db: DemoDb): void {
	for (const cls of db.classes) {
		cls.effectif = db.enrollments.filter((e) => e.class_id === cls.id && e.statut === 'active').length;
	}
}

function makePaiement(
	db: DemoDb,
	rand: () => number,
	opts: {
		enrollment: StoredEnrollment;
		type: Paiement['type'];
		statut: Paiement['statut'];
		mode: Paiement['mode'];
		date: string;
		paye_inscription: boolean;
		paye_carte: boolean;
		montant_inscription: number;
		montant_carte: number;
		motif?: string | null;
		enregistre_par: number;
	}
): Paiement {
	const id = db.nextIds.paiement++;
	const year = db.years.find((y) => y.id === opts.enrollment.year_id);
	const yearLabel = year?.libelle.slice(0, 4) ?? '2026';
	const paiement: Paiement = {
		id,
		type: opts.type,
		statut: opts.statut,
		source: 'secretariat',
		year_id: opts.enrollment.year_id,
		site_id: opts.enrollment.site_id,
		catechumene_id: opts.enrollment.catechumene_id,
		enrollment_id: opts.enrollment.id,
		paye_inscription: opts.paye_inscription,
		paye_carte: opts.paye_carte,
		montant_inscription: opts.montant_inscription,
		montant_carte: opts.montant_carte,
		montant_total: opts.montant_inscription + opts.montant_carte,
		mode: opts.mode,
		date_paiement: opts.date,
		numero_recu: `REC-${yearLabel}-${pad(id, 6)}`,
		code_inscription: `INS-${yearLabel}-${pad(id, 6)}-${suffix(rand)}`,
		motif: opts.motif ?? null,
		enregistre_par: opts.enregistre_par,
		reference_externe: null
	};
	db.paiements.push(paiement);
	opts.enrollment.paiement_id = paiement.id;
	return paiement;
}

const PENDING_NAMES: [string, string, 'M' | 'F'][] = [
	['Hounkpatin', 'Grâce', 'F'],
	['Lokonon', 'Samuel', 'M'],
	['Ahoyo', 'Esther', 'F'],
	['Soglo', 'Daniel', 'M'],
	['Tossou', 'Ruth', 'F'],
	['Yorou', 'Isaac', 'M'],
	['Boko', 'Claire', 'F'],
	['Dossa', 'Marc', 'M'],
	['Kpatcha', 'Afi', 'F'],
	['Lawani', 'Jean', 'M']
];

export function seedPhase3(db: DemoDb, rand: () => number): void {
	db.tarifs = {
		1: { year_id: 1, frais_inscription: 5000, frais_carte: 1000, repris_de_year_id: null },
		2: {
			year_id: 2,
			frais_inscription: 5000,
			frais_carte: 1000,
			repris_de_year_id: 1,
			repris_de_libelle: '2025-2026'
		}
	};

	const secretaire: User = {
		id: db.nextIds.user++,
		nom: 'Dagnon',
		prenoms: 'Martine',
		identifiant: 'secretaire1',
		email: 'secretaire1@paroisse.demo',
		role: 'secretaire',
		must_change_password: true,
		actif: true
	};
	db.users.push(secretaire);
	db.passwords.secretaire1 = 'Demo1234';

	const tarifs = db.tarifs[2]!;
	const modes: Paiement['mode'][] = ['especes', 'mobile_money', 'autre'];

	for (const enrollment of db.enrollments) {
		const yearTarifs = db.tarifs[enrollment.year_id] ?? tarifs;
		const firstInscription = enrollment.year_id === 1 || enrollment.id % 3 !== 0;
		makePaiement(db, rand, {
			enrollment,
			type: enrollment.year_id === 1 ? 'inscription' : 'reinscription',
			statut: 'valide',
			mode: modes[enrollment.id % modes.length]!,
			date: enrollment.year_id === 1 ? '2025-09-16' : '2026-09-15',
			paye_inscription: true,
			paye_carte: firstInscription,
			montant_inscription: yearTarifs.frais_inscription,
			montant_carte: firstInscription ? yearTarifs.frais_carte : 0,
			enregistre_par: secretaire.id
		});
	}

	const currentClasses = db.classes.filter((c) => c.year_id === 2);
	const n3Paroisse = currentClasses.find((c) => c.level_id === 3 && c.site_id === 1)!;

	for (let i = 0; i < PENDING_NAMES.length; i++) {
		const [nom, prenoms, sexe] = PENDING_NAMES[i]!;
		const cls = i === 0 ? n3Paroisse : currentClasses[i % currentClasses.length]!;
		const identifiant = `kt${pad(db.nextIds.catechumene, 3)}`;
		const catechumene: Catechumene = {
			id: db.nextIds.catechumene++,
			nom,
			prenoms,
			date_naissance: `2013-${pad((i % 12) + 1)}-${pad((i % 27) + 1)}`,
			lieu_naissance: 'Lokossa',
			sexe,
			contact_tuteur: `Tuteur ${nom}`,
			email: undefined,
			est_baptise: i % 2 === 0,
			date_bapteme: i % 2 === 0 ? '2014-06-01' : null,
			paroisse_bapteme: i % 2 === 0 ? 'Paroisse Saint-Joseph' : null,
			photo_url: null,
			identifiant
		};
		db.catechumenes.push(catechumene);
		db.users.push({
			id: db.nextIds.user++,
			nom,
			prenoms,
			identifiant,
			role: 'catechumene',
			site_id: cls.site_id,
			class_id: cls.id,
			must_change_password: true
		});
		db.passwords[identifiant] = 'Demo1234';

		const enrollment: StoredEnrollment = {
			id: db.nextIds.enrollment++,
			catechumene_id: catechumene.id,
			class_id: cls.id,
			year_id: 2,
			level_id: cls.level_id,
			site_id: cls.site_id,
			statut: 'en_attente_paiement',
			seuil_moyenne: 10,
			seuil_presence: 75,
			poids_mouvements: 10
		};
		db.enrollments.push(enrollment);

		if (i < 3) {
			const demande: DemandeDerogation = {
				id: db.nextIds.derogation++,
				enrollment_id: enrollment.id,
				catechumene_nom: `${prenoms} ${nom}`,
				catechumene_prenoms: prenoms,
				site_id: cls.site_id,
				site_nom: db.sites.find((s) => s.id === cls.site_id)?.nom,
				type: 'reinscription',
				demandee_par: secretaire.id,
				date_demande: '2026-09-20',
				statut: 'en_attente',
				motif_decision: null
			};
			db.derogations.push(demande);
			makePaiement(db, rand, {
				enrollment,
				type: 'reinscription',
				statut: 'en_attente',
				mode: 'derogation',
				date: '2026-09-20',
				paye_inscription: true,
				paye_carte: false,
				montant_inscription: 0,
				montant_carte: 0,
				enregistre_par: secretaire.id
			});
		}
	}

	const grantedId = db.nextIds.catechumene++;
	const grantedCat: Catechumene = {
		id: grantedId,
		nom: 'Gnonlonfoun',
		prenoms: 'Bénédicte',
		date_naissance: '2014-04-12',
		lieu_naissance: 'Cotonou',
		sexe: 'F',
		contact_tuteur: 'Tuteur Gnonlonfoun',
		est_baptise: true,
		date_bapteme: '2015-05-01',
		paroisse_bapteme: 'Paroisse Saint-Joseph',
		photo_url: null,
		identifiant: `kt${pad(grantedId, 3)}`
	};
	db.catechumenes.push(grantedCat);
	db.users.push({
		id: db.nextIds.user++,
		nom: grantedCat.nom,
		prenoms: grantedCat.prenoms,
		identifiant: grantedCat.identifiant,
		role: 'catechumene',
		site_id: n3Paroisse.site_id,
		class_id: n3Paroisse.id,
		must_change_password: true
	});
	db.passwords[grantedCat.identifiant] = 'Demo1234';
	const grantedEnr: StoredEnrollment = {
		id: db.nextIds.enrollment++,
		catechumene_id: grantedCat.id,
		class_id: n3Paroisse.id,
		year_id: 2,
		level_id: n3Paroisse.level_id,
		site_id: n3Paroisse.site_id,
		statut: 'active',
		seuil_moyenne: 10,
		seuil_presence: 75,
		poids_mouvements: 10
	};
	db.enrollments.push(grantedEnr);
	const grantedPay = makePaiement(db, rand, {
		enrollment: grantedEnr,
		type: 'derogation',
		statut: 'valide',
		mode: 'derogation',
		date: '2026-09-22',
		paye_inscription: true,
		paye_carte: true,
		montant_inscription: 0,
		montant_carte: 0,
		motif: 'Famille en grande difficulté, pièces justificatives fournies',
		enregistre_par: 1
	});
	db.derogations.push({
		id: db.nextIds.derogation++,
		enrollment_id: grantedEnr.id,
		catechumene_nom: `${grantedCat.prenoms} ${grantedCat.nom}`,
		catechumene_prenoms: grantedCat.prenoms,
		site_id: grantedEnr.site_id,
		site_nom: db.sites.find((s) => s.id === grantedEnr.site_id)?.nom,
		type: 'inscription',
		demandee_par: secretaire.id,
		date_demande: '2026-09-18',
		statut: 'accordee',
		motif_decision: 'Famille en grande difficulté, pièces justificatives fournies',
		decidee_par: 1,
		date_decision: '2026-09-22'
	});
	grantedEnr.paiement_id = grantedPay.id;

	refreshEffectifs(db);
}
