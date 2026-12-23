export const fr = {
	appName: 'Catéchèse Paroissiale',
	login: {
		title: 'Connexion',
		subtitle: 'Accédez à votre espace catéchèse',
		identifiant: 'Identifiant',
		password: 'Mot de passe',
		submit: 'Se connecter',
		forgot: 'Mot de passe oublié ? Contactez votre responsable.',
		demoAccounts: 'Comptes de démonstration',
		error: 'Identifiant ou mot de passe incorrect.',
		loading: 'Connexion…'
	},
	common: {
		loading: 'Chargement…',
		retry: 'Réessayer',
		save: 'Enregistrer',
		cancel: 'Annuler',
		confirm: 'Confirmer',
		close: 'Fermer',
		search: 'Rechercher',
		empty: 'Aucun élément',
		offline: 'Hors ligne',
		sync: 'Synchroniser maintenant',
		pending: 'en attente',
		actions: 'Actions',
		back: 'Retour',
		next: 'Suivant',
		yes: 'Oui',
		no: 'Non'
	},
	roles: {
		catechumene: 'Catéchumène',
		catechiste: 'Catéchiste',
		responsable_local: 'Responsable local',
		cure: 'Curé',
		directeur: 'Directeur / Comité',
		admin: 'Administrateur',
		parent: 'Parent / tuteur',
		responsable_mouvement: 'Responsable de mouvement',
		secretaire: 'Secrétaire'
	},
	decisions: {
		admis: 'Admis',
		refuse: 'Refusé',
		attente: 'En attente',
		modifie_cure: 'Modifié par le curé',
		auto: 'Automatique',
		comite: 'Comité',
		cure: 'Curé',
		finale: 'Finale'
	},
	yearStatus: {
		preparee: 'Préparée',
		ouverte: 'Ouverte',
		en_deliberation: 'En délibération',
		cloturee: 'Clôturée'
	},
	presence: {
		present: 'Présent',
		absent: 'Absent',
		absent_justifie: 'Justifié',
		allPresent: 'Tous présents',
		motif: 'Motif'
	},
	empty: {
		defaultTitle: 'Rien à afficher',
		defaultMessage: 'Aucun élément pour le moment.',
		search: 'Aucun résultat pour cette recherche.',
		notifications: 'Aucune notification.',
		catechumens: 'Aucun catéchumène inscrit.',
		sessions: 'Aucune séance planifiée.',
		grades: 'Aucune note saisie.',
		evaluations: 'Aucune évaluation pour cette année.',
		evaluationsNotes:
			'Aucune évaluation n’a encore été créée par le Directeur ou le Curé pour l’année en cours.',
		results: 'Aucun résultat disponible.',
		issues: 'Aucune anomalie. Vous pouvez clôturer.',
		closureWarnings: 'Aucun blocage. Vous pouvez clôturer.'
	},
	offline: {
		banner: 'Vous êtes hors ligne. Les saisies seront synchronisées au retour du réseau.',
		pending: (n: number) => (n <= 1 ? `${n} saisie en attente` : `${n} saisies en attente`),
		syncSuccess: 'Synchronisation réussie.',
		syncError: 'Échec de la synchronisation.'
	},
	nav: {
		dashboard: 'Tableau de bord',
		maClasse: 'Ma classe',
		seances: 'Séances',
		presences: 'Présences',
		notes: 'Notes',
		evaluations: 'Évaluations',
		profil: 'Profil',
		station: 'Ma station',
		resultats: 'Résultats',
		parametres: "Paramètres de l'année",
		deliberation: 'Délibération',
		suivi: 'Suivi présences',
		validations: 'Validations',
		nominations: 'Nominations',
		cycle: "Cycle de l'année",
		catechumenes: 'Catéchumènes',
		mesPresences: 'Mes présences',
		mesNotes: 'Mes notes',
		historique: 'Historique',
		documents: 'Documents',
		utilisateurs: 'Utilisateurs',
		audit: 'Journal d’audit',
		logout: 'Déconnexion',
		evenements: 'Événements',
		mouvements: 'Mouvements',
		mesMouvements: 'Mes mouvements',
		parents: 'Parents',
		enfants: 'Mes enfants',
		calendrier: 'Calendrier',
		notifications: 'Notifications',
		mesEvenements: 'Mes événements',
		inscription: 'Nouvelle inscription',
		reinscriptions: 'Réinscriptions',
		paiements: 'Paiements',
		derogations: 'Dérogations'
	},
	notifications: {
		title: 'Notifications',
		markRead: 'Marquer comme lu',
		acknowledge: 'J’ai pris connaissance'
	},
	toasts: {
		saved: 'Enregistré.',
		error: 'Une erreur est survenue.',
		forbidden: 'Accès non autorisé.',
		loggedOut: 'Vous êtes déconnecté.'
	}
} as const;

export type FrStrings = typeof fr;
