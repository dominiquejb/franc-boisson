/*
 * The beers in the cooler. Add one, rename one, or change its strength here. The names are
 * made up, and only for now (see "Beer names" in PLAN.md).
 */

export interface BeerKind {
  name: string;
  /** Alcohol, in percent. The more there is, the drunker it makes you. */
  percent: number;
  color: number;
}

export const BEERS: BeerKind[] = [
  { name: 'Grosse Rouge', percent: 5, color: 0xc8201e },
  { name: 'Bleue à Mononcle', percent: 5, color: 0x1646b8 },
  { name: 'Sapin Sale', percent: 6.5, color: 0x0f8a3c },
  { name: 'Pisse de Raton', percent: 4.1, color: 0xf2b705 },
  { name: 'Tabar-Houblon', percent: 7, color: 0xe8641b },
  { name: 'La Mauve Qui Fesse', percent: 10, color: 0x6b2fa0 },
  { name: 'Lendemain de Veille', percent: 8, color: 0x12a5a8 },
  { name: 'Matante Rosée', percent: 4.5, color: 0xe04a8b },
  { name: 'Frette Pis Cheap', percent: 4, color: 0xf0ede2 },
  { name: 'Noirceur Totale', percent: 12, color: 0x15171c },
];
