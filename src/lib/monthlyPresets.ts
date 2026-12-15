export interface MonthlyPreset {
  id: string;
  label: string;
  shortTitle: string;
  price: number;
  billingCycle: 'monthly' | 'yearly';
  minMonths: number;
  tasks: string[];
}

export const MONTHLY_PRESETS: MonthlyPreset[] = [
  {
    id: 'hosting',
    label: 'Hosting & Onderhoud (€99/mnd)',
    shortTitle: 'Hosting & Onderhoud',
    price: 99,
    billingCycle: 'monthly',
    minMonths: 12,
    tasks: [
      'WordPress & plug-in updates',
      'Back-up & SSL controle',
      'Snelheid & uptime check',
    ],
  },
  {
    id: 'seo-starter',
    label: 'SEO Starter (€299/mnd)',
    shortTitle: 'SEO Starter',
    price: 299,
    billingCycle: 'monthly',
    minMonths: 6,
    tasks: [
      'Posities & Search Console check',
      'On-page optimalisatie (tot 1u)',
      'Maandrapport & overleg',
    ],
  },
  {
    id: 'seo-pro',
    label: 'SEO Pro (€499/mnd)',
    shortTitle: 'SEO Pro',
    price: 499,
    billingCycle: 'monthly',
    minMonths: 6,
    tasks: [
      'Technische SEO & zoekwoorden',
      'Linkbuilding & autoriteit',
      'Uitgebreid maandrapport',
    ],
  },
  {
    id: 'social',
    label: 'Social Media Beheer (€499/mnd)',
    shortTitle: 'Social Media Beheer',
    price: 499,
    billingCycle: 'monthly',
    minMonths: 3,
    tasks: [
      'Contentplanning & copywriting',
      'Posts inplannen (IG & FB)',
      'Maandrapport & bijsturen',
    ],
  },
  {
    id: 'ads',
    label: 'Advertentiebeheer (€999/mnd)',
    shortTitle: 'Advertentiebeheer',
    price: 999,
    billingCycle: 'monthly',
    minMonths: 3,
    tasks: [
      'Wekelijkse optimalisatie & A/B-tests',
      'Conversiemeting & zoektermen check',
      'Maandrapport & budgetoverleg',
    ],
  },
  {
    id: 'starter',
    label: 'Pakket Starter (€599/mnd)',
    shortTitle: 'Pakket Starter',
    price: 599,
    billingCycle: 'monthly',
    minMonths: 3,
    tasks: [
      'Hosting, back-ups & updates',
      'Social media posts inplannen',
      'Maandrapport',
    ],
  },
  {
    id: 'groei',
    label: 'Pakket Groei (€899/mnd)',
    shortTitle: 'Pakket Groei',
    price: 899,
    billingCycle: 'monthly',
    minMonths: 3,
    tasks: [
      'Hosting & onderhoud',
      'SEO Starter optimalisatie',
      'Social media beheer',
      'Maandrapport & overleg',
    ],
  },
  {
    id: 'dominantie',
    label: 'Pakket Dominantie (€2.099/mnd)',
    shortTitle: 'Pakket Dominantie',
    price: 2099,
    billingCycle: 'monthly',
    minMonths: 3,
    tasks: [
      'Hosting & onderhoud',
      'SEO Pro & GEO check',
      'Social media beheer',
      'Advertentiebeheer & optimalisatie',
      'Maandelijks strategieoverleg',
    ],
  },
];
