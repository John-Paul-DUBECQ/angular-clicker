export interface GameResource {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;  
  probabilityToSpawn?: number; // pour les ressources qui apparaissent aléatoirement (ex: loot de monstre)
}

export interface ResourceCost {
  resourceId: string;
  amount: number;
}

export interface ResourceStock extends GameResource {
  amount: number;
}

export interface ResourceReward {
  resourceId: string;
  amount: number;
}

export const RESOURCE_DEFINITIONS: GameResource[] = [
  {
    id: 'chest-common',
    name: 'Coffre commun',
    description: 'Un coffre commun à ouvrir dans la loterie.',
  },
  {
    id: 'chest-rare',
    name: 'Coffre rare',
    description: 'Un coffre rare à ouvrir dans la loterie.',
  },
  {
    id: 'chest-epic',
    name: 'Coffre épique',
    description: 'Un coffre épique à ouvrir dans la loterie.',
  },
  {
    id: 'bait',
    name: 'Appât',
    description: 'Consommé par le sort Invocation pour attirer un monstre.',
  },{
    id: 'trap',
    name: 'Piège',
    description: 'Utilisé pour capturer des monstres.',
  },
  {
    id: 'ticket',
    name: 'Ticket',
    description: 'Récompense obtenue en terminant des missions.',
  },
  {
    id: 'food',
    name: 'Stock de Nourriture',
    description: 'Quantité de nourriture restante',
  },
  {
    id: 'mosh-tooth',
    name: 'Dent de Mosh',
    description: "Les dents des moshs repoussent en quelques jours, c'est d'ailleurs la monnaie utilisée chez les moshs. Quand les moshs n'ont plus d'argent, ils leurs arrive de s'arracher leurs propres dents pour payer leurs dettes.",
  },
  {
    id: 'mosh-tail',
    name: 'Queue de Mosh',
    description: 'Le Mosh aurait préféré qu\'on ne lui arrache pas sa queue; en effet, contrairement aux dents, la queue ne repousse pas.',
  },
  {
    id: 'mosh-paw',
    name: 'Patte de Mosh',
    description: 'Une patte robuste récupérée sur un Mosh.',
  },
  {
    id: 'super-mosh-core',
    name: 'Noyau de Super-Mosh',
    description: 'Un fragment d’énergie mutante.',
  },
  {
    id: 'gribouy-ink',
    name: 'Encre de Gribouy',
    description: 'Une encre épaisse aux propriétés étranges.',
  },
  {
    id: 'sea-food',
    name: 'Fruit de mer',
    description: '',
  },
  {
    id: 'mermaid-tail',
    name: 'Queue de Sirène',
    description: '',
  },
  {
    id: 'peji-tongue',
    name: 'Langue de Péji',
    description: 'Une langue rare récupérée sur un Péji.',
  },
  {
    id: 'shell',
    name: 'Coquille',
    description: '',
  },
  {
    id: 'bulb',
    name: 'Ampoule',
    description: '',
  },
  {
    id: 'cargo-scrap',
    name: 'Ferraille de cargo',
    description: 'Des pièces récupérées à bord des cargos.',
  },
  {
    id: 'warship-cell',
    name: 'Cellule de vaisseau',
    description: 'Une cellule énergétique récupérée sur les vaisseaux de guerre.',
  },
  {
    id: 'hunter-beacon',
    name: 'Balise de chasseur',
    description: 'Une balise récupérée sur les chasseurs.',
  },{
    id: 'detritus',
    name: 'Détritus',
    description: 'Des déchets récupérés dans les zones contaminées.',
  },{
    id: 'eye',
    name: 'Œil',
    description: 'Un œil récupéré sur un monstre.',
  },{
    id: 'chauvicelle-wing',
    name: 'Aile de Chauvicelle',
    description: 'Une aile récupérée sur un Chauvicelle.',
  },{
    id: 'farlulin-fur',
    name: 'Cuir de Farlulin',
    description: 'Un pelage récupéré sur un Farlulin.',
  },{
    id: 'oil',
    name: 'Huile',
    description: 'Une huile récupérée sur un monstre.',
  },{
    id: 'piyoko',
    name: 'Piyoko',
    description: 'Friandise qui a pour réputation de pouvoir tenir des décennies sans périmer. Elle n\'est plus produite depuis près de 50 ans, ce n\'est cependant pas si rare d\'en trouver.',
  },{
    id: 'salmon',
    name: 'Saumon',
    description: '',
  },{
    id: 'tuna',
    name: 'Thon',
    description: '',
  },{
    id: 'cod',
    name: 'Cabillaud',
    description: '',
  },
];
