// Aquarium vivant : à quoi ressemble une espèce. Du nom latin (genre) on tire une forme, puis des couleurs :
// celles d'une table pour les espèces connues, sinon celles que citent le nom et la description de la fiche.
// Fonctions pures (testées sur tout le noyau de l'encyclopédie) ; le dessin est dans sprites.ts.

import type { SpeciesKind, WaterType, Zone } from '$lib/types';

export type FishForm =
	| 'fuseau' | 'haut' | 'disque' | 'scalaire' | 'voile' | 'gourami' | 'vivipare' | 'killi' | 'cichlide' | 'loche' | 'cory' | 'chat' | 'pleco'
	| 'aiguille' | 'anguille' | 'clown' | 'demoiselle' | 'chirurgien' | 'papillon' | 'ange' | 'labre' | 'anthias' | 'gobie' | 'hippocampe'
	| 'ballon' | 'baliste' | 'rascasse' | 'carassin' | 'hachette';
export type InvertForm = 'crevette' | 'ecrevisse' | 'crabe' | 'ermite' | 'escargot' | 'etoile' | 'ophiure' | 'oursin' | 'benitier' | 'ver' | 'limace' | 'meduse';
export type CoralForm = 'branchu' | 'cerveau' | 'plateau' | 'champignon' | 'euphyllia' | 'anemone' | 'gorgone' | 'mou' | 'zoanthus';
export type PlantForm = 'ruban' | 'rosette' | 'tige' | 'gazon' | 'anubias' | 'fougere' | 'mousse' | 'flottante' | 'nenuphar' | 'algue' | 'boule';
export type Form = FishForm | InvertForm | CoralForm | PlantForm;

/** Comment l'habitant se déplace dans la scène. */
export type Behaviour = 'nage' | 'banc' | 'fond' | 'colle' | 'rampe' | 'plane' | 'fixe' | 'flotte' | 'derive';

export interface Look {
	group: 'poisson' | 'invertebre' | 'corail' | 'plante';
	form: Form;
	texture?: string;
	/** Couleurs : dos, flanc, ventre, nageoires (ou tissu, pointe, base, accent pour le reste). */
	back: string;
	side: string;
	belly: string;
	fin: string;
	accent: string;
	/** Bandes verticales : [position 0 (queue) → 1 (tête), largeur, couleur]. */
	bands: [number, number, string][];
	/** Lignes horizontales : [hauteur -1 (dos) → 1 (ventre), épaisseur, couleur, début, fin]. */
	lines: [number, number, string, number, number][];
	/** Points semés sur le corps. */
	spots: { n: number; r: number; color: string } | null;
	/** Arrière du corps d'une autre couleur, à partir de cette position. */
	rear: [number, string] | null;
	tail: string | null;
}

export interface SpeciesInput {
	/** Nom tel que saisi dans le bac : « Néon bleu », « Néon bleu (Paracheirodon innesi) »… */
	name: string;
	flora: boolean;
	scientificName?: string | null;
	kind?: SpeciesKind | null;
	description?: string | null;
	zone?: Zone | null;
	maxLengthCm?: number | null;
	groupMin?: number | null;
}

// --- Formes par genre ------------------------------------------------------------------------------

const FORMS: Record<Form, string> = {
	fuseau:
		'Alfaro Anostomus Aphyocharax Arnoldichthys Axelrodia Barbodes Bedotia Boehlkea Boraras Celestichthys Chilatherina Chilodus Copella Crenuchus Crossocheilus Danio Dawkinsia Desmopuntius Devario Epalzeorhynchos Garra Gyrinocheilus Hasemania Hemigrammus Inpaichthys Iriatherina Marosatherina Melanotaenia Micralestes Microdevario Nannostomus Nematobrycon Oliotius Oryzias Paracheirodon Parambassis Pethia Petitella Phenacogrammus Pimephales Poropanchax Pristella Pseudomugil Puntius Pyrrhulina Rasbora Rhadinocentrus Rhodeus Sahyadria Sundadanio Tanichthys Thayeria Trigonopoma Trigonostigma Glossolepis Cyprinella Sawbwa',
	haut: 'Barbonymus Distichodus Gymnocorymbus Hyphessobrycon Moenkhausia Puntigrus Pygocentrus Toxotes Ctenopoma Microctenopoma Anabas Etroplus Polycentrus Monocirrhus Enneacanthus Elassoma Helostoma Badis Dario',
	disque: 'Symphysodon Metynnis Monodactylus Scatophagus Heros Uaru Mesonauta Colossoma',
	scalaire: 'Pterophyllum Zanclus Platax',
	voile: 'Betta',
	gourami: 'Trichogaster Trichopodus Trichopsis Macropodus Sphaerichthys Belontia Pseudosphromenus Parosphromenus Osphronemus',
	vivipare: 'Poecilia Xiphophorus Limia Girardinus Heterandria Phalloceros Quintana Skiffia Xenotoca Ameca Goodea Micropoecilia',
	killi: 'Aphyosemion Aplocheilus Epiplatys Fundulopanchax Jordanella Nothobranchius Pachypanchax Pantodon',
	cichlide:
		'Acarichthys Altolamprologus Amatitlania Amphilophus Andinoacara Anomalochromis Apistogramma Astatotilapia Astronotus Aulonocara Biotodoma Chromidotilapia Cleithracara Copadichromis Crenicichla Cynotilapia Cyprichromis Cyrtocara Dicrossus Dimidiochromis Eretmodus Geophagus Gymnogeophagus Hemichromis Herichthys Hypsophrys Iodotropheus Julidochromis Labeotropheus Labidochromis Laetacara Lamprologus Maylandia Melanochromis Mikrogeophagus Nannacara Neolamprologus Nimbochromis Ophthalmotilapia Parachromis Paracyprichromis Pelvicachromis Petrochromis Placidochromis Protomelas Pseudotropheus Pundamilia Rocio Satanoperca Sciaenochromis Steatocranus Taeniacara Telmatochromis Thorichthys Tropheus Variabilichromis Xenotilapia',
	loche: 'Ambastaia Botia Chromobotia Syncrossus Yasuhikotakia',
	cory: 'Corydoras Aspidoras Scleromystax Megalechis Brochis',
	chat: 'Agamyxis Hara Kryptopterus Microglanis Pimelodus Platydoras Synodontis Chiloscyllium',
	pleco: 'Ancistrus Baryancistrus Hypancistrus Hypostomus Otocinclus Panaqolus Panaque Parotocinclus Pterygoplichthys Sewellia Sturisoma Rineloricaria',
	aiguille: 'Farlowella Doryrhamphus Dermogenys Aeoliscus Syngnathus',
	anguille: 'Apteronotus Erpetoichthys Gnathonemus Macrognathus Mastacembelus Misgurnus Pangio Pholidichthys Polypterus Gymnothorax Heteroconger',
	clown: 'Amphiprion Premnas',
	demoiselle: 'Abudefduf Amblyglyphidodon Chromis Chrysiptera Dascyllus Lepidozygus Plectroglyphidodon Pomacentrus Stegastes Apogon Cheilodipterus Ostorhinchus Pterapogon Sphaeramia Zoramia Sargocentron',
	chirurgien: 'Acanthurus Ctenochaetus Naso Paracanthurus Zebrasoma Siganus',
	papillon: 'Chaetodon Chelmon Forcipiger Hemitaurichthys Heniochus',
	ange: 'Centropyge Genicanthus Holacanthus Pomacanthus Pygoplites',
	labre: 'Bodianus Cirrhilabrus Coris Gomphosus Halichoeres Labroides Macropharyngodon Paracheilinus Pseudocheilinus Stethojulis Thalassoma Wetmorella',
	anthias: 'Pseudanthias Assessor Calloplesiops Gramma Liopropoma Pictichromis Plesiops Pseudochromis',
	gobie:
		'Amblyeleotris Amblygobius Atrosalarias Brachygobius Bryaninops Channa Cirrhitichthys Cryptocentrus Ecsenius Elacatinus Gobiodon Hypseleotris Meiacanthus Mogurnda Nemateleotris Neocirrhites Ophioblennius Opistognathus Oxycirrhites Paracirrhites Ptereleotris Rhinogobius Salarias Signigobius Stonogobiops Synchiropus Tateurndina Trimma Valenciennea',
	hippocampe: 'Hippocampus',
	ballon: 'Arothron Canthigaster Carinotetraodon Colomesus Dichotomyctere Lactoria Ostracion Tetraodon Diodon',
	baliste: 'Balistapus Balistoides Cantherhines Odonus Rhinecanthus Sufflamen Xanthichthys',
	rascasse: 'Dendrochirus Pterois',
	carassin: 'Carassius Cyprinus',
	hachette: 'Carnegiella Gasteropelecus Thoracocharax',

	crevette: 'Alpheus Atya Atyaephyra Atyopsis Caridina Hymenocera Lysmata Neocaridina Periclimenes Rhynchocinetes Saron Stenopus Thor Macrobrachium Ancylomenes',
	ecrevisse: 'Cambarellus Cherax Procambarus Enoplometopus',
	crabe: 'Geosesarma Limnopilos Lybia Mithraculus Neopetrolisthes Percnon Stenorhynchus',
	ermite: 'Calcinus Clibanarius Dardanus Paguristes',
	escargot: 'Anentome Brotia Clithon Conomurex Faunus Marisa Melanoides Nassarius Neritina Physella Planorbarius Planorbella Pomacea Sinotaia Tectus Trochus Turbo Tylomelania Vittina',
	etoile: 'Archaster Echinaster Fromia Linckia Protoreaster',
	ophiure: 'Ophiarachna',
	oursin: 'Diadema Echinometra Heterocentrotus Lytechinus Mespilia Tripneustes',
	benitier: 'Ctenoides Hippopus Pedum Tridacna',
	ver: 'Sabellastarte Spirobranchus',
	limace: 'Elysia',
	meduse: 'Cassiopea',

	branchu: 'Acropora Anacropora Hydnophora Pocillopora Porites Seriatopora Stylophora',
	cerveau: 'Acanthastrea Acanthophyllia Blastomussa Caulastraea Cynarina Cyphastrea Dipsastraea Favites Fungia Galaxea Leptastrea Lobophyllia Micromussa Oulophyllia Platygyra Scolymia Symphyllia Trachyphyllia Wellsophyllia',
	plateau: 'Echinophyllia Echinopora Leptoseris Merulina Montipora Mycedium Pachyseris Pavona Pectinia Turbinaria',
	champignon: 'Amplexidiscus Discosoma Rhodactis Ricordea',
	euphyllia: 'Alveopora Catalaphyllia Duncanopsammia Euphyllia Goniopora Heliofungia Physogyra Plerogyra Polyphyllia',
	anemone: 'Cerianthus Condylactis Entacmaea Heteractis Macrodactyla Stichodactyla',
	gorgone: 'Gorgonia',
	mou: 'Caementabunda Capnella Cladiella Lobophytum Nephthea Sarcophyton Sinularia Heteroxenia Xenia Anthelia',
	zoanthus: 'Briareum Clavularia Palythoa Parazoanthus Tubastraea Tubipora Zoanthus',

	ruban: 'Acorus Blyxa Crinum Cyperus Isoetes Potamogeton Sagittaria Vallisneria',
	rosette: 'Aponogeton Barclaya Cryptocoryne Echinodorus Helanthium Lagenandra Lobelia Samolus Hottonia',
	tige: 'Alternanthera Ammannia Bacopa Cabomba Callitriche Cardamine Ceratophyllum Didiplis Eichhornia Hemigraphis Heteranthera Hydrocotyle Hygrophila Limnophila Lindernia Ludwigia Lysimachia Mayaca Myriophyllum Najas Nesaea Persicaria Pogostemon Proserpinaca Ranunculus Rotala Tonina Chara Nitella Egeria Elodea',
	gazon: 'Elatine Eleocharis Glossostigma Lilaeopsis Marsilea Micranthemum Staurogyne Utricularia Hemianthus',
	anubias: 'Anubias Bucephalandra',
	fougere: 'Bolbitis Ceratopteris Microsorum Leptochilus',
	mousse: 'Fissidens Fontinalis Leptodictyum Monosolenium Riccardia Riccia Taxiphyllum Vesicularia',
	flottante: 'Lemna Limnobium Phyllanthus Ricciocarpos Salvinia Spirodela Trapa Pistia Azolla',
	nenuphar: 'Nuphar Nymphaea Nymphoides',
	algue: 'Caulerpa Chaetomorpha Codium Gracilaria Halimeda Ulva',
	boule: 'Aegagropila'
};

const FORM_BY_GENUS = new Map<string, Form>();
for (const [form, genera] of Object.entries(FORMS)) for (const g of genera.split(' ')) FORM_BY_GENUS.set(g.toLowerCase(), form as Form);

const FISH_FORMS = new Set<Form>(['fuseau', 'haut', 'disque', 'scalaire', 'voile', 'gourami', 'vivipare', 'killi', 'cichlide', 'loche', 'cory', 'chat', 'pleco', 'aiguille', 'anguille', 'clown', 'demoiselle', 'chirurgien', 'papillon', 'ange', 'labre', 'anthias', 'gobie', 'hippocampe', 'ballon', 'baliste', 'rascasse', 'carassin', 'hachette']);
const INVERT_FORMS = new Set<Form>(['crevette', 'ecrevisse', 'crabe', 'ermite', 'escargot', 'etoile', 'ophiure', 'oursin', 'benitier', 'ver', 'limace', 'meduse']);
const CORAL_FORMS = new Set<Form>(['branchu', 'cerveau', 'plateau', 'champignon', 'euphyllia', 'anemone', 'gorgone', 'mou', 'zoanthus']);

export const groupOf = (form: Form): Look['group'] =>
	FISH_FORMS.has(form) ? 'poisson' : INVERT_FORMS.has(form) ? 'invertebre' : CORAL_FORMS.has(form) ? 'corail' : 'plante';

/** Habitant saisi à la main, sans fiche : on reconnaît les mots courants. Du plus précis au plus général. */
const KEYWORDS: [RegExp, Form][] = [
	[/hippocampe/, 'hippocampe'], [/scalaire/, 'scalaire'], [/discus/, 'disque'], [/combattant|betta/, 'voile'], [/gourami|colisa/, 'gourami'],
	[/guppy|guppies|molly|platy|xipho|endler/, 'vivipare'], [/killi/, 'killi'], [/cory/, 'cory'], [/ancistrus|pleco|otocinclus|loricari/, 'pleco'],
	[/kuhli|anguille|murene/, 'anguille'], [/loche|botia/, 'loche'], [/clown/, 'clown'], [/chirurgien/, 'chirurgien'], [/papillon/, 'papillon'], [/poisson.ange/, 'ange'],
	[/demoiselle|chromis/, 'demoiselle'], [/labre/, 'labre'], [/gobie|blennie|mandarin/, 'gobie'], [/tetrodon|coffre/, 'ballon'], [/baliste/, 'baliste'], [/rascasse/, 'rascasse'],
	[/poisson rouge|carassin|koi|voile de chine/, 'carassin'], [/hachette/, 'hachette'], [/cichlid|ramirezi|apisto/, 'cichlide'], [/barbus|barbu/, 'haut'], [/silure|poisson.chat/, 'chat'],
	[/crevette/, 'crevette'], [/ecrevisse/, 'ecrevisse'], [/ermite|pagure/, 'ermite'], [/crabe/, 'crabe'], [/etoile/, 'etoile'], [/oursin/, 'oursin'], [/benitier/, 'benitier'],
	[/escargot|neritina|planorbe|physe|ampullaire|melanoide|turbo/, 'escargot'],
	[/anemone/, 'anemone'], [/euphyllia/, 'euphyllia'], [/zoanthus/, 'zoanthus'], [/gorgone/, 'gorgone'], [/corail mou|sarcophyton|xenia/, 'mou'], [/corail|acropora/, 'branchu'],
	[/vallisner|sagittaire/, 'ruban'], [/anubia|bucephal/, 'anubias'], [/fougere|microsorum/, 'fougere'], [/mousse/, 'mousse'], [/lentille|flottant|pistia|salvinia/, 'flottante'], [/nenuphar|lotus|nymphe/, 'nenuphar'],
	[/gazon|eleocharis|hemianthus|glossostigma/, 'gazon'], [/algue|caulerp/, 'algue'], [/echinodorus|crypto/, 'rosette']
];

export const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ');

// Une image par espèce précise. Les noms usuels ne servent qu'aux saisies sans fiche.
const TEXTURES = new Map<string, string[]>([
	['Apistogramma hongsloi', ['Apistogramma de Hongslo', 'Apistogramma honglois']],
	['Hyphessobrycon amandae', ['Tétra ember', 'Tétra amande', 'Tétra amandae']],
	['Ancistrus cirrhosus', ['Ancistrus']],
	['Hypancistrus zebra', ['Pléco zèbre', 'L046']],
	['Pterophyllum scalare', ['Scalaire']],
	['Betta splendens', ['Combattant']],
	['Trichogaster lalius', ['Gourami nain']],
	['Corydoras panda', []],
	['Paracheirodon innesi', ['Néon bleu']],
	['Poecilia reticulata', ['Guppy']],
	['Paracanthurus hepatus', ['Chirurgien bleu royal']],
	['Zebrasoma flavescens', ['Chirurgien jaune']],
	['Amphiprion ocellaris', ['Poisson-clown ocellé', 'Poisson-clown ocellaris']],
	['Chromis viridis', ['Chromis vert']],
	['Pseudanthias squamipinnis', ['Anthias à écailles']],
	['Synchiropus splendidus', ['Poisson mandarin']],
	['Vesicularia dubyana', ['Mousse de Java']],
	['Anubias barteri', ['Anubia', 'Anubias']],
	['Vallisneria spiralis', ['Vallisnérie spiralée', 'Valisnérie spiralée', 'Valisnérie spiralea']]
]);
const aliases = new Map<string, string>();
const textures = new Map<string, string>();
for (const [latin, names] of TEXTURES) {
	const key = latin.toLowerCase();
	textures.set(key, `/vivant/${key.replace(' ', '-')}.webp`);
	for (const name of names) aliases.set(plain(name), latin);
}

/** Nom latin d'un habitant : celui de la fiche, sinon celui écrit entre parenthèses ou saisi tel quel. */
export function latinOf(input: SpeciesInput): string | null {
	if (input.scientificName) return input.scientificName;
	const inside = /\(([^()]+)\)\s*$/.exec(input.name)?.[1];
	for (const text of [inside, input.name]) {
		if (!text) continue;
		const name = text.trim().replace(/\s+/g, ' ');
		const alias = aliases.get(plain(name));
		if (alias) {
			const form = FORM_BY_GENUS.get(alias.split(' ')[0].toLowerCase())!;
			if ((groupOf(form) === 'plante') === input.flora) return alias;
		}
		if (FORM_BY_GENUS.has(name.split(' ')[0].toLowerCase())) return name;
	}
	return null;
}

export function formOf(input: SpeciesInput): Form {
	const genus = latinOf(input)?.split(' ')[0].toLowerCase();
	const known = genus ? FORM_BY_GENUS.get(genus) : undefined;
	if (known) return known;
	const name = plain(input.name);
	const guess = KEYWORDS.find(([re]) => re.test(name))?.[1];
	if (guess && (groupOf(guess) === 'plante') === input.flora) return guess;
	if (input.flora || input.kind === 'plante') return 'tige';
	if (input.kind === 'corail') return 'mou';
	if (input.kind === 'invertebre') return 'escargot';
	return 'fuseau';
}

// --- Couleurs --------------------------------------------------------------------------------------

const DEFAULTS: Partial<Look> = { bands: [], lines: [], spots: null, rear: null, tail: null };

/** Couleurs de départ d'une forme : crédibles même si la fiche ne dit rien. */
const BASE: Partial<Record<Form, [string, string, string, string, string]>> = {
	fuseau: ['#7f8f86', '#c3cec6', '#eef2ec', '#d8dfd6', '#e07a4f'],
	haut: ['#8a7d5c', '#d2c08a', '#f1e9cf', '#d9a066', '#3a342b'],
	disque: ['#9b5a34', '#d98d4b', '#edc48b', '#c96f3a', '#3f86a8'],
	scalaire: ['#8d9592', '#d9dedb', '#f3f5f2', '#c6cdca', '#23292a'],
	voile: ['#22337f', '#3556c8', '#5d7be0', '#c23b57', '#7fd6e8'],
	gourami: ['#6f86a0', '#a8bed2', '#dbe5ec', '#c4d2de', '#d98246'],
	vivipare: ['#8f8c6c', '#d6cfa3', '#f1edd6', '#f0843c', '#3c8fd0'],
	killi: ['#4f7f92', '#69b6c4', '#c9e7e6', '#f0a93a', '#c2352e'],
	cichlide: ['#6d7350', '#b9b36c', '#e8dfae', '#8fb3bd', '#e08a3c'],
	loche: ['#6d6247', '#b3a679', '#ebe0c0', '#c9b98a', '#2b2620'],
	cory: ['#7b6a55', '#b9a78c', '#ece1cd', '#cbbba2', '#33302c'],
	chat: ['#4a4038', '#85745f', '#c9b99f', '#8d7c68', '#231f1c'],
	pleco: ['#33302b', '#57503f', '#8d8267', '#4a4436', '#d9c58f'],
	aiguille: ['#5e5339', '#958259', '#cbb98a', '#b5a274', '#3c3423'],
	anguille: ['#6a4a2c', '#b9824a', '#e2bb85', '#b07c47', '#2b2019'],
	clown: ['#d9560f', '#f77f1e', '#ffa347', '#f98a2b', '#ffffff'],
	demoiselle: ['#1f58b8', '#2f86e6', '#7ec0f3', '#3f94e8', '#ffd23c'],
	chirurgien: ['#4a3b2f', '#7d6349', '#a78b69', '#6c563f', '#e8b13a'],
	papillon: ['#d8b53a', '#f6dc6e', '#fff6d6', '#f2c838', '#1f1f22'],
	ange: ['#24337d', '#3e58c0', '#f0b936', '#f0b936', '#1b1f3d'],
	labre: ['#3b8c6d', '#63c596', '#f1a7a0', '#e8685d', '#3e62c9'],
	anthias: ['#d85a49', '#ff8d6d', '#ffc79c', '#e06fae', '#8b46b8'],
	gobie: ['#9a8a70', '#d8c8a9', '#f3ead6', '#dccfb4', '#b5562f'],
	hippocampe: ['#a5782a', '#dfae48', '#f3d58c', '#e9c46d', '#6e4c18'],
	ballon: ['#87803c', '#d2c964', '#f7f4da', '#cfc56b', '#2a2a1f'],
	baliste: ['#3c4c5e', '#6f879c', '#c8d3da', '#8fa6b8', '#e7b53a'],
	rascasse: ['#8f3524', '#c4573d', '#f0d5c4', '#dba08b', '#fff3ea'],
	carassin: ['#d8480f', '#f4761d', '#ffc06b', '#ff9a45', '#ffffff'],
	hachette: ['#8d8f7a', '#d4d6c0', '#f4f4e6', '#dfe0cf', '#3b3a33'],
	crevette: ['#b5321f', '#e0553a', '#f39a7d', '#f0b39b', '#ffffff'],
	ecrevisse: ['#24508f', '#3a78c4', '#86b0e2', '#d96b3b', '#16305a'],
	crabe: ['#7a3d22', '#b8653a', '#e0a070', '#8c4a2b', '#f1d2ac'],
	ermite: ['#8b6b4e', '#c9ab85', '#eadcc3', '#c33f2b', '#3f86c4'],
	escargot: ['#5a4327', '#9c7a45', '#d8bd86', '#c9b68c', '#2d2115'],
	etoile: ['#b0391f', '#e0633a', '#f5a26e', '#7c2413', '#fbe0b5'],
	ophiure: ['#3e6b3a', '#6b9c58', '#b7cf96', '#33542e', '#e2d9a5'],
	oursin: ['#1e1a2b', '#3b3352', '#6a5f8a', '#2a243c', '#d06b4b'],
	benitier: ['#2b5b9c', '#2fa7c0', '#6be0c8', '#d8cfbd', '#16305c'],
	ver: ['#7d4a34', '#c9835e', '#f1cda9', '#a65a7a', '#ffffff'],
	limace: ['#2f7a45', '#59b36a', '#b7e3a0', '#3d9257', '#f1e6a0'],
	meduse: ['#7a6f9c', '#b8a8cf', '#e8def0', '#8f7fb5', '#ffffff'],
	branchu: ['#7a4fa8', '#a878d6', '#e4c6ff', '#5b3a84', '#8df0e0'],
	cerveau: ['#2f7a52', '#4fbf78', '#c4f2a6', '#7a3150', '#ff9a5c'],
	plateau: ['#a34a26', '#de7a3c', '#ffc081', '#6f3018', '#9ff0c9'],
	champignon: ['#2c4fa0', '#4a80de', '#93c4ff', '#8f3bb0', '#6cf0c0'],
	euphyllia: ['#2f6d4c', '#4cb87c', '#c8ff9e', '#7a5a3b', '#f0b7ff'],
	anemone: ['#8c6a4d', '#c99f78', '#f3dcbc', '#a24d7a', '#d9ff9c'],
	gorgone: ['#5b3b86', '#8f63bf', '#cfa9ee', '#472c6b', '#f0e0ff'],
	mou: ['#8a7458', '#c4ab86', '#f0e0c0', '#6e5b43', '#fff4d8'],
	zoanthus: ['#3b7a46', '#66c262', '#e8f58c', '#7a4a33', '#ff8f4a'],
	ruban: ['#1f6b34', '#3f9a47', '#8fd070', '#17502a', '#b8e68f'],
	rosette: ['#2a6b33', '#4f9c43', '#9ccf6b', '#1d4d26', '#c8e39a'],
	tige: ['#2e7a36', '#58ab48', '#a8db6c', '#205a29', '#e08a5a'],
	gazon: ['#2f8a3a', '#5cbb4a', '#a9e36c', '#216b2b', '#d0f09a'],
	anubias: ['#1b5230', '#2f7a40', '#6fae5c', '#3b2c1c', '#a5cf80'],
	fougere: ['#255c2e', '#44873c', '#86b85c', '#3a2c1b', '#b5d883'],
	mousse: ['#245a2b', '#3f8539', '#7fb854', '#1b4421', '#a7d274'],
	flottante: ['#3a8a3d', '#6cbf55', '#b8ea85', '#8a7a55', '#dcf7a8'],
	nenuphar: ['#7a2f2c', '#b8513f', '#e08f62', '#4c2420', '#f2c08a'],
	algue: ['#2b7d3a', '#57b04a', '#b0e070', '#1d5a2a', '#e06a7a'],
	boule: ['#1f5a2a', '#397f36', '#6fae4f', '#17451f', '#93c96a']
};

type Patch = Partial<Omit<Look, 'group' | 'form'>>;
const K = '#1d1f24';
const W = '#fbfaf5';

/** Livrées connues : genre, ou genre + espèce (prioritaire). */
const LIVERIES: Record<string, Patch> = {
	'paracheirodon innesi': { back: '#5d6b4c', side: '#b9c3ad', belly: '#eef0e6', fin: '#dfe5dc', lines: [[-0.25, 0.34, '#21c8f5', 0.12, 0.97], [0.36, 0.5, '#ee2b34', 0, 0.52]] },
	'paracheirodon axelrodi': { back: '#5a5540', side: '#c5bfa8', belly: '#f1ecdf', fin: '#e4dfd2', lines: [[-0.28, 0.34, '#1fc4f7', 0.1, 0.97], [0.36, 0.62, '#ea2230', 0, 0.94]] },
	'paracheirodon simulans': { back: '#4f5a50', side: '#b9c1b5', belly: '#eef0ea', lines: [[-0.2, 0.46, '#1fd2f0', 0, 0.97], [0.45, 0.35, '#e2574a', 0.1, 0.7]] },
	'hyphessobrycon herbertaxelrodi': { back: '#77754f', side: '#c9c8a7', belly: '#eeeedd', lines: [[-0.2, 0.22, '#f2f7d8', 0, 0.95], [0.2, 0.5, K, 0, 0.9]] },
	'hemigrammus erythrozonus': { back: '#8c8f82', side: '#cdd2c6', belly: '#f1f3ec', lines: [[-0.05, 0.24, '#ff7a2f', 0, 0.98]] },
	'hemigrammus rhodostomus': { back: '#84917d', side: '#d0dace', belly: '#f3f6f0', tail: W, bands: [[0.93, 0.2, '#e3262e']] },
	'hemigrammus bleheri': { back: '#84917d', side: '#d0dace', belly: '#f3f6f0', tail: W, bands: [[0.9, 0.28, '#e3262e']] },
	'petitella georgiae': { back: '#84917d', side: '#d0dace', belly: '#f3f6f0', tail: W, bands: [[0.93, 0.18, '#e3262e']] },
	'hyphessobrycon eques': { back: '#a72b1c', side: '#e2422c', belly: '#f58a63', fin: '#c92f22', spots: { n: 2, r: 0.045, color: K } },
	'hyphessobrycon amandae': { back: '#d9571c', side: '#f9822f', belly: '#ffb36b', fin: '#fb8f3c' },
	'gymnocorymbus ternetzi': { back: '#6f7277', side: '#a9adb1', belly: '#d5d8da', fin: '#2b2c30', rear: [0.42, '#3a3b40'], bands: [[0.62, 0.05, K], [0.78, 0.05, K]] },
	'nematobrycon palmeri': { back: '#5b6a8c', side: '#9fb6d8', belly: '#f1ead0', lines: [[0.12, 0.44, '#22264a', 0, 0.95]], fin: '#d9cf93' },
	'danio rerio': { back: '#8a8f5a', side: '#e9e5bd', belly: '#f7f5e2', lines: [[-0.45, 0.2, '#27408f', 0, 0.85], [-0.02, 0.2, '#27408f', 0, 0.85], [0.42, 0.18, '#27408f', 0, 0.8]] },
	'danio margaritatus': { back: '#26385a', side: '#38557f', belly: '#d59a63', fin: '#e8432e', spots: { n: 26, r: 0.022, color: '#f6ecc6' } },
	'celestichthys': { back: '#26385a', side: '#38557f', belly: '#d59a63', fin: '#e8432e', spots: { n: 26, r: 0.022, color: '#f6ecc6' } },
	'trigonostigma': { back: '#b4693a', side: '#eea46c', belly: '#ffd9b3', fin: '#f08c4a', rear: [0.46, '#26293a'] },
	'boraras': { back: '#c2321f', side: '#ee5233', belly: '#ffab86', fin: '#f06a4a', lines: [[0, 0.26, K, 0.1, 0.8]] },
	'puntigrus': { back: '#b98434', side: '#efc678', belly: '#fff0cd', fin: '#ee4a2b', bands: [[0.05, 0.1, K], [0.34, 0.12, K], [0.64, 0.12, K], [0.92, 0.07, K]] },
	'puntius titteya': { back: '#9c2418', side: '#d8432f', belly: '#f29a7f', fin: '#d8432f', lines: [[-0.05, 0.16, '#5a1a14', 0.05, 0.95]] },
	'pethia conchonius': { back: '#a4502c', side: '#e8744b', belly: '#f7b08d', fin: '#d9694a', spots: { n: 1, r: 0.05, color: K } },
	'tanichthys': { back: '#6b5a35', side: '#c2a468', belly: '#f4e6c2', fin: '#e8452f', lines: [[-0.1, 0.18, '#f6eec2', 0, 0.95], [0.1, 0.12, '#a83a2a', 0, 0.9]] },
	'melanotaenia boesemani': { back: '#3a5d9e', side: '#5b86cf', belly: '#a9c4e8', fin: '#f59b27', rear: [0.55, '#f8982a'] },
	'melanotaenia praecox': { back: '#2c63ae', side: '#4fa0ec', belly: '#b7dcf8', fin: '#e8382e' },
	'glossolepis': { back: '#8f1f16', side: '#d2382a', belly: '#ec7f68', fin: '#c23023' },
	'epalzeorhynchos bicolor': { back: '#151518', side: '#26262c', belly: '#3a3a42', fin: '#1b1b20', tail: '#ee3a22' },
	'epalzeorhynchos frenatum': { back: '#45413c', side: '#6d675e', belly: '#a19a8e', fin: '#f0603a', tail: '#f0603a' },
	'sahyadria': { back: '#6f7d6e', side: '#ccd6cb', belly: '#f3f5ef', tail: '#f3c93a', lines: [[-0.12, 0.2, '#e2322b', 0.45, 0.98], [0.12, 0.26, K, 0, 0.98]] },
	'pygocentrus': { back: '#4e5a62', side: '#8f9ca3', belly: '#e0482f', fin: '#59636a', spots: { n: 22, r: 0.012, color: '#dfe8ec' } },
	'pterophyllum': { bands: [[0.14, 0.07, K], [0.5, 0.1, K], [0.9, 0.05, K]] },
	'zanclus': { back: '#f0d23c', side: '#fbf3c8', belly: '#fffbe6', fin: '#f6e9a0', bands: [[0.02, 0.1, K], [0.72, 0.26, K]] },
	'symphysodon': { back: '#b2542a', side: '#e58a4a', belly: '#f3b878', fin: '#3f8fb0', bands: [[0.12, 0.05, '#8c4022'], [0.3, 0.05, '#8c4022'], [0.48, 0.05, '#8c4022'], [0.66, 0.05, '#8c4022'], [0.88, 0.05, '#5f2a18']], lines: [[-0.75, 0.1, '#45a6c4', 0.2, 0.9], [0.75, 0.1, '#45a6c4', 0.2, 0.9]] },
	'betta splendens': { back: '#22308a', side: '#3a57d6', belly: '#6c86ec', fin: '#d23a58', accent: '#79d8f0' },
	'trichogaster lalius': { back: '#c4452a', side: '#ee6a43', belly: '#f7a47c', fin: '#e8593a', bands: [[0.1, 0.05, '#47b9dd'], [0.24, 0.05, '#47b9dd'], [0.38, 0.05, '#47b9dd'], [0.52, 0.05, '#47b9dd'], [0.66, 0.05, '#47b9dd'], [0.8, 0.05, '#47b9dd']] },
	'trichogaster chuna': { back: '#c98a1f', side: '#f2b83f', belly: '#ffe19a', fin: '#f4c052' },
	'trichopodus leerii': { back: '#7a5a3f', side: '#b7937a', belly: '#e8743c', fin: '#d6b6a0', spots: { n: 46, r: 0.014, color: '#fbf3ea' }, lines: [[-0.02, 0.1, '#2c211c', 0, 0.95]] },
	'trichopodus trichopterus': { back: '#5d83a8', side: '#94b8d6', belly: '#cfe1ee', spots: { n: 2, r: 0.04, color: K } },
	'macropodus': { back: '#3b7f9c', side: '#59b0c9', belly: '#a8dbe2', fin: '#d6452f', bands: [[0.1, 0.07, '#d6452f'], [0.28, 0.07, '#d6452f'], [0.46, 0.07, '#d6452f'], [0.64, 0.07, '#d6452f']] },
	'poecilia reticulata': { back: '#7c8a6a', side: '#c9cfa9', belly: '#efeedd', fin: '#f2762c', tail: '#f2762c', accent: '#3aa0e0', spots: { n: 5, r: 0.035, color: '#3aa0e0' } },
	'poecilia wingei': { back: '#6d7a4e', side: '#bccb7c', belly: '#eef0d0', fin: '#f08a2c', tail: '#f0a030', spots: { n: 6, r: 0.04, color: '#e8452c' } },
	'poecilia sphenops': { back: '#0f0f12', side: '#1f2026', belly: '#33343c', fin: '#17171b' },
	'xiphophorus hellerii': { back: '#b8361c', side: '#e8542e', belly: '#f89a6c', fin: '#f0673a', accent: '#1d1f24', lines: [[0, 0.1, '#a3260f', 0, 0.95]] },
	'xiphophorus': { back: '#d4461c', side: '#f56a2e', belly: '#ffae78', fin: '#f57a3c' },
	'mikrogeophagus': { back: '#b89a3c', side: '#ecc85a', belly: '#e88a78', fin: '#f09a4a', spots: { n: 22, r: 0.014, color: '#59c3ea' }, bands: [[0.86, 0.05, K], [0.55, 0.12, '#2a2d38']] },
	'apistogramma cacatuoides': { back: '#8a7f55', side: '#cfc07e', belly: '#f1e6b4', fin: '#f2622a', lines: [[0, 0.16, K, 0, 0.95]] },
	'apistogramma agassizii': { back: '#5a7a92', side: '#8fb7c9', belly: '#e9c86a', fin: '#ef8a34', lines: [[0, 0.16, K, 0, 0.95]] },
	'pelvicachromis': { back: '#7c6a45', side: '#d9c27f', belly: '#d8416a', fin: '#f0c04a', lines: [[-0.25, 0.2, '#4b3a2a', 0, 0.95]] },
	'labidochromis': { back: '#e0a80f', side: '#ffd02a', belly: '#ffe27a', fin: '#ffcf33', accent: K },
	'neolamprologus leleupi': { back: '#e08a10', side: '#fdb42a', belly: '#ffd87a', fin: '#fdb42a' },
	'pseudotropheus demasoni': { back: '#143a86', side: '#6bb6f5', belly: '#8fcaf8', fin: '#4b90da', bands: [[0.08, 0.1, '#142a63'], [0.28, 0.1, '#142a63'], [0.48, 0.1, '#142a63'], [0.68, 0.1, '#142a63'], [0.88, 0.1, '#142a63']] },
	'maylandia estherae': { back: '#e0701c', side: '#fb9440', belly: '#ffc28a', fin: '#fb9d50' },
	'sciaenochromis': { back: '#123a9c', side: '#2468e6', belly: '#5a9cf5', fin: '#2f74ea' },
	'amatitlania': { back: '#6a7484', side: '#aab6c2', belly: '#d9dfe2', bands: [[0.06, 0.07, K], [0.22, 0.07, K], [0.38, 0.07, K], [0.54, 0.07, K], [0.7, 0.07, K], [0.86, 0.06, K]] },
	'astronotus': { back: '#2f2c26', side: '#54493a', belly: '#c06a2c', fin: '#2f2c26', spots: { n: 14, r: 0.045, color: '#e0702a' } },
	'julidochromis': { back: '#caa24a', side: '#f3df9f', belly: '#fff6d6', lines: [[-0.6, 0.18, K, 0, 1], [-0.15, 0.18, K, 0, 1], [0.3, 0.16, K, 0, 1]] },
	'corydoras aeneus': { back: '#5a6a45', side: '#a8a57a', belly: '#ecdcc4', fin: '#d4bd98' },
	'corydoras panda': { back: '#d9b9a0', side: '#f1dac6', belly: '#fbeee2', bands: [[0.02, 0.12, K], [0.84, 0.14, K]] },
	'corydoras sterbai': { back: '#3a332c', side: '#5d5144', belly: '#d9c4a6', fin: '#ee9a34', spots: { n: 44, r: 0.018, color: '#f0e2c6' } },
	'corydoras paleatus': { back: '#5e6a52', side: '#a9b093', belly: '#ede6d0', spots: { n: 14, r: 0.04, color: '#3b4238' } },
	'corydoras pygmaeus': { back: '#7a7a6a', side: '#c4c5b4', belly: '#efefe4', lines: [[0, 0.22, K, 0, 0.98]] },
	'corydoras': { spots: { n: 26, r: 0.022, color: '#3a352f' } },
	'ancistrus': { spots: { n: 34, r: 0.016, color: '#c9b987' } },
	'hypancistrus': { back: '#141416', side: '#ececea', belly: '#f7f7f4', fin: '#e8e8e4', bands: [[0.05, 0.08, K], [0.23, 0.09, K], [0.41, 0.09, K], [0.59, 0.09, K], [0.77, 0.09, K], [0.93, 0.06, K]] },
	'otocinclus': { back: '#7b7052', side: '#c3b78e', belly: '#f1ebd6', lines: [[0.05, 0.3, '#3a3223', 0, 0.98]] },
	'pangio': { back: '#c9702c', side: '#f0a35a', belly: '#ffd3a0', bands: [[0.08, 0.06, '#3a2015'], [0.2, 0.06, '#3a2015'], [0.32, 0.06, '#3a2015'], [0.44, 0.06, '#3a2015'], [0.56, 0.06, '#3a2015'], [0.68, 0.06, '#3a2015'], [0.8, 0.06, '#3a2015'], [0.92, 0.05, '#3a2015']] },
	'chromobotia': { back: '#d8691b', side: '#f89a35', belly: '#ffc883', fin: '#e23a24', bands: [[0.12, 0.14, K], [0.52, 0.16, K], [0.88, 0.09, K]] },
	'kryptopterus': { back: '#b9cdd2', side: '#dfeaec', belly: '#f2f8f8', fin: '#e6f0f1', lines: [[-0.1, 0.1, '#7a8a8e', 0, 0.8]] },
	'amphiprion ocellaris': { bands: [[0.06, 0.1, W], [0.44, 0.16, W], [0.8, 0.12, W]] },
	'amphiprion percula': { bands: [[0.06, 0.1, W], [0.44, 0.16, W], [0.8, 0.12, W]] },
	'amphiprion clarkii': { back: '#1c1a1a', side: '#3a2f28', belly: '#f3a12c', fin: '#f6b63c', tail: '#fdf3d5', bands: [[0.42, 0.13, W], [0.8, 0.11, W]] },
	'amphiprion frenatus': { back: '#a82a17', side: '#e2492a', belly: '#f58a5a', fin: '#ec5a34', bands: [[0.8, 0.1, W]] },
	'amphiprion': { bands: [[0.8, 0.11, W]] },
	'premnas': { back: '#7a1414', side: '#b52323', belly: '#d94a3a', fin: '#c22c28', bands: [[0.06, 0.04, W], [0.44, 0.05, W], [0.8, 0.06, W]] },
	'chromis viridis': { back: '#3fae9c', side: '#7fe0cb', belly: '#cbf6e8', fin: '#8fe6d4' },
	'chrysiptera parasema': { back: '#143fc0', side: '#2764ee', belly: '#4d86f5', fin: '#2f6cf0', tail: '#ffd12a' },
	'chrysiptera hemicyanea': { back: '#143fc0', side: '#2764ee', belly: '#ffd12a', fin: '#ffd12a', tail: '#ffd12a' },
	'dascyllus aruanus': { back: '#f0f0ec', side: '#fbfbf7', belly: '#ffffff', fin: K, tail: '#f4f4f0', bands: [[0.22, 0.17, K], [0.55, 0.17, K], [0.88, 0.14, K]] },
	'dascyllus trimaculatus': { back: '#0f0f12', side: '#1f1f25', belly: '#2d2d35', fin: '#131317', spots: { n: 2, r: 0.05, color: W } },
	'pterapogon': { back: '#c9ccc6', side: '#eceee9', belly: '#fbfcf8', fin: '#2a2a2e', bands: [[0.32, 0.06, K], [0.62, 0.07, K], [0.88, 0.06, K]] },
	'paracanthurus': { back: '#1331c9', side: '#2450f0', belly: '#3f74f7', fin: '#1a35b8', tail: '#ffd21f', lines: [[-0.42, 0.42, '#11143a', 0, 0.86], [0.2, 0.2, '#11143a', 0, 0.45]] },
	'zebrasoma flavescens': { back: '#efc400', side: '#ffdd22', belly: '#ffe968', fin: '#ffd91a', accent: W },
	'zebrasoma xanthurum': { back: '#3a1fa8', side: '#5733d8', belly: '#6d4be8', fin: '#3a22b0', tail: '#ffd21f' },
	'acanthurus leucosternon': { back: '#f3c91d', side: '#4b98ec', belly: '#8cc2f7', fin: '#f3c91d', bands: [[0.92, 0.12, K]] },
	'chelmon': { back: '#e8e8e0', side: '#fbfbf5', belly: '#ffffff', fin: '#f59a28', bands: [[0.08, 0.12, '#f28a1e'], [0.34, 0.1, '#f28a1e'], [0.6, 0.09, '#f28a1e'], [0.86, 0.06, '#f28a1e']] },
	'heniochus': { back: '#f1f1ec', side: '#ffffff', belly: '#ffffff', fin: '#ffd52e', tail: '#ffd52e', bands: [[0.2, 0.22, K], [0.66, 0.2, K]] },
	'centropyge bicolor': { back: '#f0bf0c', side: '#ffd626', belly: '#ffe566', fin: '#ffd626', tail: '#ffd626', rear: [0.56, '#1d2fa8'] },
	'centropyge loricula': { back: '#d8310f', side: '#fb4d1c', belly: '#ff7a3c', fin: '#f04a1c', bands: [[0.3, 0.05, K], [0.45, 0.05, K], [0.6, 0.05, K], [0.75, 0.05, K]] },
	'centropyge flavissima': { back: '#efb80a', side: '#ffd428', belly: '#ffe46b', fin: '#ffd428' },
	'pomacanthus imperator': { back: '#1c2c7a', side: '#2d47ac', belly: '#4360c4', fin: '#f3c22d', tail: '#f6b62c', lines: [[-0.6, 0.12, '#f7d53c', 0, 0.75], [-0.3, 0.12, '#f7d53c', 0, 0.75], [0, 0.12, '#f7d53c', 0, 0.75], [0.3, 0.12, '#f7d53c', 0, 0.75], [0.6, 0.12, '#f7d53c', 0, 0.75]] },
	'pygoplites': { back: '#e6a21a', side: '#fbbd33', belly: '#ffe08e', bands: [[0.14, 0.09, '#e8f0ff'], [0.34, 0.09, '#e8f0ff'], [0.54, 0.09, '#e8f0ff'], [0.74, 0.08, '#e8f0ff']] },
	'pseudocheilinus hexataenia': { back: '#6a2a8c', side: '#b04a8c', belly: '#e0709c', fin: '#5cb85a', lines: [[-0.65, 0.12, '#f59a32', 0, 0.95], [-0.35, 0.12, '#f59a32', 0, 0.95], [-0.05, 0.12, '#f59a32', 0, 0.95], [0.25, 0.12, '#f59a32', 0, 0.95]] },
	'halichoeres chrysus': { back: '#eeb400', side: '#ffd21c', belly: '#ffe566', fin: '#ffd63c' },
	'labroides': { back: '#1c3f9c', side: '#5fb0f2', belly: '#d6ecfb', lines: [[-0.05, 0.42, K, 0, 1]] },
	'gramma loreto': { back: '#8c1fb0', side: '#b83ad8', belly: '#d873ea', fin: '#c04bdc', tail: '#ffd12a', rear: [0.5, '#ffca22'] },
	'pseudochromis fridmani': { back: '#8a1fb8', side: '#bd3fe6', belly: '#d673f2', fin: '#b43ce0' },
	'nemateleotris': { back: '#efe6c2', side: '#fbf3dd', belly: '#ffffff', fin: '#f28a4a', tail: '#d63a2a', rear: [0.5, '#e0452c'] },
	'synchiropus': { back: '#0f5fc0', side: '#1f8fe0', belly: '#3fc0c8', fin: '#2456d8', bands: [[0.2, 0.08, '#f5812c'], [0.4, 0.08, '#f5812c'], [0.6, 0.08, '#f5812c'], [0.8, 0.07, '#f5812c']] },
	'cryptocentrus': { back: '#e0a800', side: '#ffcd1f', belly: '#ffe06a', fin: '#ffd23a', spots: { n: 18, r: 0.014, color: '#4ab8f0' } },
	'elacatinus': { back: '#16181f', side: '#2a2d38', belly: '#f3f5f4', lines: [[-0.2, 0.3, '#2fa8f5', 0, 1]] },
	'gobiodon okinawae': { back: '#efb800', side: '#ffd61f', belly: '#ffe768', fin: '#ffdc3c' },
	'pterois': { bands: [[0.06, 0.06, W], [0.18, 0.04, W], [0.3, 0.06, W], [0.42, 0.04, W], [0.54, 0.06, W], [0.66, 0.04, W], [0.78, 0.06, W], [0.92, 0.05, W]] },
	'dendrochirus': { bands: [[0.1, 0.07, W], [0.3, 0.05, W], [0.5, 0.07, W], [0.7, 0.05, W], [0.9, 0.06, W]] },
	'ostracion': { back: '#efc200', side: '#ffdf2e', belly: '#ffeb7a', spots: { n: 20, r: 0.03, color: K } },
	'arothron': { spots: { n: 40, r: 0.02, color: W } },
	'cyprinus': { back: '#e8e4da', side: '#faf8f2', belly: '#ffffff', fin: '#f3efe6', spots: { n: 5, r: 0.11, color: '#ea5122' } },
	'neocaridina': { back: '#b3160f', side: '#e6301f', belly: '#ff7a5c', fin: '#f05a44' },
	'caridina multidentata': { back: '#7d7a63', side: '#c9c7ad', belly: '#efeedd', fin: '#d9d7c0', spots: { n: 16, r: 0.02, color: '#7a4a34' } },
	'caridina': { back: '#a51612', side: '#e23a2c', belly: '#fbf5ee', fin: '#f0d8cc', bands: [[0.25, 0.14, W], [0.6, 0.14, W]] },
	'lysmata amboinensis': { back: '#d11a1a', side: '#f3c23c', belly: '#ffe596', fin: '#fff', lines: [[-0.7, 0.5, '#d11a1a', 0, 1], [-0.75, 0.16, W, 0, 1]] },
	'lysmata debelius': { back: '#9c0f16', side: '#d81f28', belly: '#f05a58', fin: '#ffffff', spots: { n: 6, r: 0.02, color: W } },
	'stenopus': { back: '#d8261f', side: '#fbf7f0', belly: '#ffffff', fin: '#fbf7f0', bands: [[0.15, 0.13, '#d8261f'], [0.45, 0.13, '#d8261f'], [0.75, 0.13, '#d8261f']] },
	'procambarus': { back: '#1c4fb5', side: '#3f86ee', belly: '#8dbbf8', fin: '#2f6fe0' },
	'cambarellus': { back: '#c24f12', side: '#f2812c', belly: '#ffbb7a', fin: '#f07a2a' },
	'linckia': { back: '#1c4fd0', side: '#3f7df2', belly: '#8db4fb', fin: '#153da6' },
	'diadema': { back: '#0f0d18', side: '#1f1b30', belly: '#3a345a', fin: '#17142a' },
	'alternanthera': { back: '#8c1f34', side: '#c23a4e', belly: '#ef8a86', fin: '#5e1524', accent: '#f0b0a0' },
	'ammannia': { back: '#b3502c', side: '#e88450', belly: '#ffc08c', fin: '#7a3018', accent: '#ffd9a8' },
	'rotala': { back: '#6a8f3a', side: '#d98a56', belly: '#f59a86', fin: '#3f6a2a', accent: '#f0607a' },
	'ludwigia': { back: '#8a4a2c', side: '#cf5a3c', belly: '#f2946a', fin: '#5a2f1c', accent: '#f0b06a' },
	'gracilaria': { back: '#8c1f3a', side: '#c8405c', belly: '#f08a94', fin: '#5e1428' }
};

const COLORS: [RegExp, string][] = [
	[/turquoise/, '#2fc4c4'], [/bleu/, '#3a7ff0'], [/rouge|ecarlate|cerise|rubis/, '#e0382c'], [/orange|corail|abricot|feu\b/, '#f5822c'], [/jaune|citron/, '#ffd02a'],
	[/dore|\bor\b|miel/, '#e3b13c'], [/vert|emeraude|olive/, '#57b35a'], [/violet|pourpre|lilas|mauve/, '#9a4fd8'], [/rose/, '#f08aa8'], [/noir/, '#23242a'], [/blanc|ivoire|creme/, '#f7f5ec'],
	[/brun|marron|chocolat|bronze|cuivr/, '#8f6238'], [/argent/, '#ccd5d8'], [/gris/, '#8f979c'], [/beige|sable|creme/, '#dcc9a0']
];

/** Couleurs citées par un texte, dans leur ordre d'apparition (sans doublon). Les couleurs de l'eau ne comptent pas. */
export function colorsIn(text: string): string[] {
	const t = plain(text).replace(/eaux? (noires?|blanches?|claires?|vertes?)/g, ' ').replace(/d or\b/g, 'dore').replace(/(vers|algues|racines) \w+/g, ' ');
	return COLORS.map(([re, color]) => ({ at: t.search(re), color }))
		.filter((c) => c.at >= 0)
		.sort((a, b) => a.at - b.at)
		.map((c) => c.color);
}

/** Mélange de deux couleurs #rrggbb. */
export function mix(a: string, b: string, t: number): string {
	const p = (h: string) => [1, 3, 5].map((i) => parseInt((h.length === 4 ? '#' + [...h.slice(1)].map((c) => c + c).join('') : h).slice(i, i + 2), 16));
	const x = p(a);
	const y = p(b);
	return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

const COUNTS: Record<string, number> = { une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7 };

/** Livrée tirée des mots de la fiche : couleurs dans l'ordre, puis bandes, ligne ou points s'ils sont cités. */
function describedPatch(form: Form, text: string): Patch {
	const colors = colorsIn(text);
	if (!colors.length) return {};
	const main = colors[0];
	const second = colors[1] ?? null;
	const patch: Patch = { side: main, back: mix(main, '#101820', 0.32), belly: mix(main, '#ffffff', 0.5), fin: second ?? mix(main, '#ffffff', 0.18), accent: second ?? BASE[form]![4] };
	if (groupOf(form) === 'corail' || groupOf(form) === 'plante') return { ...patch, fin: undefined };
	const t = plain(text);
	const ink = second ?? (main === '#23242a' ? '#f7f5ec' : '#23242a');
	if (/horizontal|ligne|bande sombre|longitudinal|bande (bleue|rouge|noire|orange)/.test(t)) patch.lines = [[-0.05, 0.26, ink, 0, 0.95]];
	else if (/raye|rayure|bandes|zebre|anneaux|annele/.test(t)) {
		const n = COUNTS[/(deux|trois|quatre|cinq|six|sept) (?:\w+ )?(?:bandes|rayures)/.exec(t)?.[1] ?? ''] ?? 4;
		patch.bands = Array.from({ length: n }, (_, i) => [0.1 + (0.74 * i) / Math.max(1, n - 1), 0.32 / n + 0.02, ink] as [number, number, string]);
	} else if (/points|tachet|perle|mouchet|ocell|pointill/.test(t)) patch.spots = { n: 20, r: 0.024, color: ink };
	else if (/bicolore/.test(t) && second) patch.rear = [0.5, second];
	return patch;
}

/** Teintes de coraux [ombre, tissu, pointe] : quand la fiche ne cite pas de couleur, l'espèce en garde une à elle. */
const CORAL_TINTS: [string, string, string][] = [
	['#7a4fa8', '#a878d6', '#e4c6ff'], ['#2f7a52', '#4fc07c', '#c9ffae'], ['#a8405f', '#e8708e', '#ffd0d8'], ['#2a5fa8', '#4c94e6', '#b5dcff'], ['#b0622a', '#ee9a4a', '#ffdb9a'], ['#2a8a8a', '#4cc9c0', '#c2fff0']
];
const hash = (t: string) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** L'apparence complète d'un habitant. Toujours la même pour la même espèce. */
export function lookOf(input: SpeciesInput): Look {
	const form = formOf(input);
	const latin = latinOf(input)?.toLowerCase().split(/\s+/) ?? [];
	const base = BASE[form]!;
	const species = latin.slice(0, 2).join(' ');
	const livery = LIVERIES[species] ?? LIVERIES[latin[0] ?? ''];
	const patch: Patch = livery ? { ...livery } : groupOf(form) === 'plante' ? {} : describedPatch(form, `${input.name}. ${input.description ?? ''}`);
	if (groupOf(form) === 'corail' && !patch.side) {
		const [back, side, belly] = CORAL_TINTS[hash(latin.join(' ') || input.name) % CORAL_TINTS.length];
		Object.assign(patch, { back, side, belly });
	}
	const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
	return { group: groupOf(form), form, texture: textures.get(species), back: base[0], side: base[1], belly: base[2], fin: base[3], accent: base[4], ...DEFAULTS, ...clean } as Look;
}

// --- Comportement ----------------------------------------------------------------------------------

export function behaviourOf(input: SpeciesInput, form = formOf(input)): Behaviour {
	const group = groupOf(form);
	if (form === 'flottante') return 'flotte';
	if (group === 'plante' || group === 'corail') return 'fixe';
	if (group === 'invertebre') return ['etoile', 'oursin', 'benitier', 'ver'].includes(form) ? 'fixe' : form === 'meduse' ? 'derive' : 'rampe';
	if (form === 'hippocampe') return 'plane';
	if (form === 'pleco') return 'colle';
	if (form === 'cory' || form === 'loche' || form === 'gobie' || (form === 'anguille' && input.zone !== 'milieu') || (form === 'chat' && input.zone === 'bas')) return 'fond';
	if ((input.groupMin ?? 1) >= 5 || ['fuseau', 'hachette'].includes(form)) return 'banc';
	return 'nage';
}

const NIGHT_FORMS = new Set<Form>(['pleco', 'chat', 'loche', 'anguille', 'ecrevisse', 'escargot']);
/** Espèces qui s'animent quand la lumière baisse. */
export const isNocturnal = (form: Form): boolean => NIGHT_FORMS.has(form);

/** Taille adulte (cm) : celle de la fiche, sinon une valeur typique de la forme. */
export function sizeCm(input: SpeciesInput, form = formOf(input)): number {
	if (input.maxLengthCm && input.maxLengthCm > 0) return input.maxLengthCm;
	const typical: Partial<Record<Form, number>> = { fuseau: 5, vivipare: 5, disque: 16, scalaire: 14, voile: 7, clown: 9, chirurgien: 20, ange: 12, carassin: 18, crevette: 3, escargot: 3, pleco: 13, ballon: 12, baliste: 25, rascasse: 30, hippocampe: 14 };
	return typical[form] ?? 8;
}

/**
 * Longueur à l'écran (px) pour une largeur de vue donnée. Les écarts sont adoucis (puissance 0,6) : un néon reste
 * visible et un chirurgien ne remplit pas l'écran, mais l'ordre des tailles est toujours juste.
 */
export function screenLength(cm: number, viewWidth: number): number {
	const scale = Math.min(1.7, Math.max(0.55, viewWidth / 390));
	return Math.min(viewWidth * 0.42, Math.max(17, 14.5 * Math.min(cm, 60) ** 0.6)) * scale;
}

export const isSalt = (w: WaterType) => w === 'mer' || w === 'recif';
