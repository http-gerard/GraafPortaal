import { QuoteData, ServiceItem } from '../types';

export interface StudioGraafSlideCard {
  title: string;
  text: string;
}

export interface StudioGraafApproachRow {
  number: string;
  label: string;
  items: string[];
}

export interface StudioGraafSituationRow {
  vandaag: string;
  doel: string;
  hoe: string;
}

export interface StudioGraafSlide {
  id: string;
  kind:
    | 'cover'
    | 'situation'
    | 'service_value'
    | 'service_approach'
    | 'host_single'
    | 'planning'
    | 'promises'
    | 'investment'
    | 'terms'
    | 'closing';
  theme: 'dark' | 'light';
  eyebrow: string;
  title: string;
  subtitle?: string;
  photo?: string;
  photoSide?: 'left' | 'right';
  cards?: StudioGraafSlideCard[];
  rows?: StudioGraafApproachRow[];
  banner?: string;
  situationRows?: StudioGraafSituationRow[];
  promisesLeft?: string[];
  promisesRight?: string[];
  planningSteps?: { step: string; title: string; detail: string }[];
  termsBlocks?: { title: string; text: string }[];
  nextSteps?: string[];
}

export interface StudioGraafSkillModule {
  code: string;
  name: string;
  defaultPrice: number;
  billingType: 'one_off' | 'monthly';
  unit: string;
  watIsHet: string;
  meerwaarde: { title: string; text: string }[];
  kanttekening: string;
  slide1Subtitle: string;
  slide1Cards: StudioGraafSlideCard[];
  slide2Rows: StudioGraafApproachRow[];
  slide2Banner: string;
  defaultPhoto: string;
  planningNote?: string;
}

export const STUDIO_GRAAF_PHOTOS = [
  { id: 'duo-loft-tablet', label: 'Warre & Gérard (Loft tablet — Voorpagina/Slot)', path: '/offerte-assets/duo-loft-tablet.jpg' },
  { id: 'duo-klantgesprek-zetel', label: 'Warre & Gérard (Klantgesprek zetel)', path: '/offerte-assets/duo-klantgesprek-zetel.jpg' },
  { id: 'warre-baksteen-map', label: 'Warre (Baksteen map)', path: '/offerte-assets/warre-baksteen-map.jpg' },
  { id: 'gerard-klantgesprek-tablet', label: 'Gérard (Klantgesprek tablet)', path: '/offerte-assets/gerard-klantgesprek-tablet.jpg' },
  { id: 'warre-whiteboard-wijzen', label: 'Warre (Whiteboard wijzen)', path: '/offerte-assets/warre-whiteboard-wijzen.jpg' },
  { id: 'warre-whiteboard-netwerkevent', label: 'Warre (Whiteboard netwerk)', path: '/offerte-assets/warre-whiteboard-netwerkevent.jpg' },
  { id: 'warre-cafe-laptop-grafiek', label: 'Warre (Laptop grafiek)', path: '/offerte-assets/warre-cafe-laptop-grafiek.jpg' },
  { id: 'gerard-fotostudio-camera', label: 'Gérard (Fotostudio camera)', path: '/offerte-assets/gerard-fotostudio-camera.jpg' },
];

export const STUDIO_GRAAF_BUNDLES = [
  { code: 'PAK-STARTER', name: 'Pakket Starter (Hosting + Social basis)', price: 599, billingType: 'monthly' as const },
  { code: 'PAK-GROEI', name: 'Pakket Groei (Hosting + SEO Starter + Social basis)', price: 899, billingType: 'monthly' as const },
  { code: 'PAK-DOMINANTIE', name: 'Pakket Dominantie (Hosting + SEO Pro + Social basis + Ads beheer)', price: 2099, billingType: 'monthly' as const },
];

export const STUDIO_GRAAF_SKILL_MODULES: Record<string, StudioGraafSkillModule> = {
  WEB: {
    code: 'WEB',
    name: 'Website ontwikkeling',
    defaultPrice: 2999,
    billingType: 'one_off',
    unit: 'project',
    watIsHet:
      'Een website is de plek waar bezoekers beslissen of ze contact opnemen. Wij bouwen websites in WordPress met Elementor, in de huisstijl van [klant]. De website is volledig mobiel, snel, SEO-geoptimaliseerd bij oplevering en klaar voor Google. [klant] past teksten en foto\'s zelf aan, zonder programmeerkennis, en blijft eigenaar van de website en alle inhoud.',
    meerwaarde: [
      { title: 'Meer aanvragen', text: 'Een duidelijke structuur en een contactformulier dat rechtstreeks in jullie CRM landt.' },
      { title: 'Professionele uitstraling', text: 'Binnen enkele seconden is duidelijk wat [klant] doet en voor wie.' },
      { title: 'Gevonden in Google', text: 'SEO-geoptimaliseerd bij oplevering: structuur, snelheid, titels en Google-koppeling.' },
      { title: 'Werkt op elke telefoon', text: 'Volledig mobiel gebouwd en snel op elk toestel.' },
      { title: 'Zelf aanpasbaar', text: 'Jullie passen teksten en foto\'s zelf aan zonder programmeerkennis.' },
      { title: 'Eigendom van jullie', text: 'Geen afhankelijkheid van één leverancier: de website en inhoud blijven van jullie.' },
    ],
    kanttekening: 'Een nieuwe website brengt niet vanzelf meer bezoekers. Daarvoor zijn SEO of advertenties nodig.',
    slide1Subtitle: 'SEO-geoptimaliseerd bij oplevering, snel op mobiel en 100% van jullie.',
    slide1Cards: [
      { title: 'Meer aanvragen', text: 'Duidelijke structuur met contactformulier gekoppeld aan jullie CRM.' },
      { title: 'Professionele uitstraling', text: 'Meteen helder wat [klant] doet en waarom klanten voor jullie kiezen.' },
      { title: 'Gevonden in Google', text: 'SEO-geoptimaliseerd bij oplevering als stevige basis voor Google.' },
      { title: 'Werkt op elke telefoon', text: 'Vlot, scherp en mobielvriendelijk op elk scherm.' },
      { title: 'Zelf aanpasbaar', text: 'Teksten en foto\'s passen jullie zelf aan in WordPress met Elementor.' },
      { title: 'Eigendom van jullie', text: 'Geen vendor lock-in: website, logins en content blijven volledig van jullie.' },
    ],
    slide2Rows: [
      { number: '01', label: 'Voorbereiden', items: ['Intake en analyse', 'Voorstel op maat', 'Ontwerprichting', 'Structuur en teksten'] },
      { number: '02', label: 'Bouwen', items: ['WordPress met Elementor', 'Mobiel en snel', 'SEO-basis en Google-koppeling', 'Formulier naar jullie CRM'] },
      { number: '03', label: 'Opleveren', items: ['Feedbackronde', 'Livegang na testen', 'GDPR in orde', 'Finale oplevering'] },
    ],
    slide2Banner: 'Basispakket: 5 pagina\'s, SEO-geoptimaliseerd bij oplevering, GDPR, CRM-koppeling en eigenaarschap voor €2.999 excl. btw.',
    defaultPhoto: '/offerte-assets/warre-whiteboard-wijzen.jpg',
    planningNote: 'Eerste oplevering dag 10, aanpassingsmeeting dag 15, finale oplevering dag 20 (4 weken).',
  },
  SHOP: {
    code: 'SHOP',
    name: 'Webshop',
    defaultPrice: 4999,
    billingType: 'one_off',
    unit: 'project',
    watIsHet:
      'Een webshop laat klanten van [klant] online bestellen en betalen, ook buiten de openingsuren. Wij bouwen de shop in WordPress, in de huisstijl van [klant], SEO-geoptimaliseerd bij oplevering, met het basispakket van 5 pagina\'s, 25 producten en online betalingen.',
    meerwaarde: [
      { title: 'Verkopen dag en nacht', text: 'Klanten bestellen en betalen wanneer het hen past.' },
      { title: 'Betalingen geregeld', text: 'Bancontact, iDEAL en kaartbetalingen werken vlot en veilig.' },
      { title: 'Overzicht van bestellingen', text: 'Producten, bestellingen en betalingen in één systeem.' },
      { title: 'Mobiel vlot', text: 'Snel afrekenen op smartphone en desktop.' },
      { title: 'Groeit mee', text: 'Start met het basispakket en breid uit wanneer de shop groeit.' },
      { title: 'Eigendom van jullie', text: 'Volledig eigendom van de shop, producten en klantdata.' },
    ],
    kanttekening: 'Een webshop verkoopt pas als er verkeer is. Zichtbaarheid via SEO of advertenties is een aparte stap.',
    slide1Subtitle: 'SEO-geoptimaliseerd bij oplevering, veilig afrekenen en zelf te beheren.',
    slide1Cards: [
      { title: 'Verkopen dag en nacht', text: 'Klanten bestellen ook buiten de openingsuren.' },
      { title: 'Betalingen geregeld', text: 'Online betalingen veilig en direct gekoppeld.' },
      { title: 'Overzicht van bestellingen', text: 'Producten, voorraad en orders op één plek.' },
      { title: 'Mobiel vlot', text: 'Gemaakt voor vlot winkelen op elke telefoon.' },
      { title: 'Groeit mee', text: 'Klaar om later producten, varianten en koppelingen toe te voegen.' },
      { title: 'Eigendom van jullie', text: 'De volledige webshop en klantgegevens blijven van jullie.' },
    ],
    slide2Rows: [
      { number: '01', label: 'Voorbereiden', items: ['Intake en doelen', 'Producten en structuur', 'Ontwerprichting', 'Teksten en beelden'] },
      { number: '02', label: 'Bouwen', items: ['Bouw in WordPress', '25 producten invoeren', 'Betalingen koppelen', 'SEO-basis en mobiel snel'] },
      { number: '03', label: 'Opleveren', items: ['Feedbackronde', 'Testbestellingen', 'Livegang', 'Finale oplevering'] },
    ],
    slide2Banner: 'Basispakket webshop: 5 pagina\'s, 25 producten, online betalingen en SEO-geoptimaliseerd bij oplevering.',
    defaultPhoto: '/offerte-assets/warre-whiteboard-wijzen.jpg',
    planningNote: 'Eerste oplevering dag 10, aanpassingsmeeting dag 15, finale oplevering dag 20.',
  },
  HOST: {
    code: 'HOST',
    name: 'Hosting en onderhoud',
    defaultPrice: 99,
    billingType: 'monthly',
    unit: 'mnd',
    watIsHet:
      'Met hosting en onderhoud zorgen wij dat de website van [klant] online blijft, veilig is en up-to-date. Alles voor één vast bedrag: hosting, 5 mailboxen, SSL-certificaat, back-ups, updates, bugfixes en support.',
    meerwaarde: [
      { title: 'Hosting', text: 'Snelle en stabiele Europese servers voor jullie website.' },
      { title: '5 mailboxen', text: 'Professionele e-mailadressen inbegrepen in het pakket.' },
      { title: 'SSL-certificaat', text: 'Veilige verbinding en vertrouwen voor elke bezoeker.' },
      { title: 'Back-ups', text: 'Automatische reservekopieën zodat de site altijd hersteld kan worden.' },
      { title: 'Updates en bugfixes', text: 'Plug-ins en WordPress blijven veilig en up-to-date.' },
      { title: 'Support', text: 'Eén aanspreekpunt als er iets misloopt: jullie bellen ons direct.' },
    ],
    kanttekening: 'Hosting en onderhoud start 1 maand na de finale oplevering met de afgesproken minimumlooptijd.',
    slide1Subtitle: 'Alles voor één vast bedrag, niets apart.',
    slide1Cards: [
      { title: 'Hosting', text: 'Snelle en betrouwbare hosting zonder omkijken.' },
      { title: '5 mailboxen', text: 'Professionele mailboxen inbegrepen.' },
      { title: 'SSL', text: 'Beveiligde verbinding standaard actief.' },
      { title: 'Back-ups', text: 'Automatische back-ups voor snelle terugzetting.' },
      { title: 'Updates en bugfixes', text: 'Doorlopend onderhoud en beveiligingsupdates.' },
      { title: 'Support', text: 'Rechtstreekse lijn met Studio Graaf bij vragen of problemen.' },
    ],
    slide2Rows: [],
    slide2Banner: 'Eén vast bedrag, niets apart.',
    defaultPhoto: '/offerte-assets/warre-cafe-laptop-grafiek.jpg',
  },
  ADS: {
    code: 'ADS',
    name: 'Advertentiebeheer (Google en Meta)',
    defaultPrice: 999,
    billingType: 'monthly',
    unit: 'mnd',
    watIsHet:
      'Met advertenties op Google en Meta bereiken jullie mensen op het moment dat ze zoeken of net geïnteresseerd zijn. Eerst meten, dan pas adverteren: we volgen campagnes wekelijks op en sturen bij op wat echte aanvragen oplevert.',
    meerwaarde: [
      { title: 'Meer aanvragen', text: 'Gericht op mensen in jullie regio die nu op zoek zijn.' },
      { title: 'Meer bekendheid', text: 'Zichtbaar op de juiste schermen op het juiste moment.' },
      { title: 'Constante instroom', text: 'Campagnes draaien door en houden jullie pipeline gevuld.' },
      { title: 'Gericht bereik', text: 'We sluiten ruis uit en focussen op relevante doelgroepen.' },
      { title: 'Meetbaar resultaat', text: 'Elke klik en aanvraag meten we in jullie eigen account.' },
      { title: 'Zelf aan het stuur', text: 'Account en data blijven volledig eigendom van [klant].' },
    ],
    kanttekening: 'Het advertentiebudget komt bovenop het beheer en wordt rechtstreeks door Google en Meta gefactureerd. Resultaten kunnen we niet garanderen.',
    slide1Subtitle: 'Google & Meta, gericht op mensen in jullie regio.',
    slide1Cards: [
      { title: 'Meer aanvragen', text: 'Gerichte campagnes voor kwalitatieve leads in jullie werkgebied.' },
      { title: 'Meer bekendheid', text: 'Snel zichtbaar bij mensen die jullie nog niet kenden.' },
      { title: 'Constante instroom', text: 'Wekelijkse bijsturing voor stabiele aanvragen.' },
      { title: 'Gericht bereik', text: 'Geen verspild budget: we sluiten irrelevante zoektermen uit.' },
      { title: 'Meetbaar resultaat', text: 'Conversiemeting op formulieren, telefoon en e-mail.' },
      { title: 'Zelf aan het stuur', text: 'Het advertentieaccount en alle data blijven eigendom van [klant].' },
    ],
    slide2Rows: [
      { number: '01', label: 'Voorbereiden en opzetten', items: ['Conversiemeting instellen', 'Doelgroepen bepalen', 'Campagne met 3 ads', 'Teksten en beelden'] },
      { number: '02', label: 'Live en beheren', items: ['Campagnes live zetten', 'Monitoren en bijsturen', 'A/B-tests op ads', 'Budget bewaken'] },
      { number: '03', label: 'Optimaliseren en rapporteren', items: ['Campagnes optimaliseren', 'Resultaten meten', 'Maandrapport', 'Maandelijks overleg'] },
    ],
    slide2Banner: 'Opstart eenmalig €1.499 (indien apart). Advertentiebudget staat los en wordt rechtstreeks aan Google/Meta betaald.',
    defaultPhoto: '/offerte-assets/gerard-klantgesprek-tablet.jpg',
    planningNote: 'Contentdag dag 5 (indien gewenst), advertentieconcepten dag 10, eerste campagnes live dag 15.',
  },
  BRAND: {
    code: 'BRAND',
    name: 'Branding',
    defaultPrice: 1499,
    billingType: 'one_off',
    unit: 'project',
    watIsHet:
      'Branding is hoe [klant] eruitziet en overkomt: het logo, de kleuren, de lettertypes en de toon. Jullie krijgen twee logoconcepten, onbeperkte revisies en een complete huisstijlgids.',
    meerwaarde: [
      { title: 'Herkenbaar', text: 'Wie overal dezelfde stijl ziet, onthoudt [klant] sneller.' },
      { title: 'Professioneel', text: 'Een sterke uitstraling schept vertrouwen nog voor het eerste gesprek.' },
      { title: 'Consistent', text: 'Elke post, wagen en pagina volgt dezelfde lijn.' },
      { title: 'Vertrouwen', text: 'Klanten voelen direct dat jullie zaak op orde is.' },
      { title: 'Een duidelijk verhaal', text: 'Visuele identiteit die past bij wie jullie zijn.' },
      { title: 'Klaar voor gebruik', text: 'Logo en huisstijl in alle formaten voor online en drukwerk.' },
    ],
    kanttekening: 'Een nieuwe huisstijl is smaak, geen wetenschap. Daarom starten we met een intake en leggen we twee concepten voor.',
    slide1Subtitle: 'Twee concepten, onbeperkte revisies en een heldere huisstijlgids.',
    slide1Cards: [
      { title: 'Herkenbaar', text: 'Eén duidelijke lijn die blijft hangen bij klanten.' },
      { title: 'Professioneel', text: 'Direct een sterke indruk bij elke eerste kennismaking.' },
      { title: 'Consistent', text: 'Dezelfde uitstraling op website, drukwerk en sociale media.' },
      { title: 'Vertrouwen', text: 'Straalt kwaliteit en betrouwbaarheid uit.' },
      { title: 'Een duidelijk verhaal', text: 'Ontworpen vanuit wie [klant] echt is.' },
      { title: 'Klaar voor gebruik', text: 'Alle bestandsformaten direct bruikbaar voor elke leverancier.' },
    ],
    slide2Rows: [
      { number: '01', label: 'Ontdekken', items: ['Intake en vragenlijst', 'Inspiratie en richting', 'Twee logoconcepten', 'Eerste oplevering'] },
      { number: '02', label: 'Uitwerken', items: ['Kleurenpalet', 'Typografie', 'Aanpassingsmeeting', 'Onbeperkte revisies'] },
      { number: '03', label: 'Opleveren', items: ['Logo in alle formaten', 'Huisstijlgids', 'Alle bestandsformaten', 'Finale oplevering'] },
    ],
    slide2Banner: 'Basispakket branding: 2 logoconcepten, kleurenpalet, typografie, onbeperkte revisies en huisstijlgids.',
    defaultPhoto: '/offerte-assets/duo-klantgesprek-zetel.jpg',
    planningNote: 'Eerste oplevering dag 10, aanpassingsmeeting dag 15, finale oplevering dag 20 (4 weken).',
  },
  SOC: {
    code: 'SOC',
    name: 'Social media beheer',
    defaultPrice: 499,
    billingType: 'monthly',
    unit: 'mnd',
    watIsHet:
      'Sociale media houden [klant] zichtbaar bij klanten, prospecten en kandidaten. Wij beheren Instagram en Facebook: we bepalen de toon, schrijven de teksten, bewerken de beelden en plannen elke week in.',
    meerwaarde: [
      { title: 'Bekender in de regio', text: 'Mensen herkennen jullie naam en gezicht.' },
      { title: 'Organische groei', text: 'Een vast ritme bouwt stap voor stap een publiek op.' },
      { title: 'Meer aanvragen', text: 'Versterkt jullie website en advertenties op lange termijn.' },
      { title: 'Top of mind', text: 'Blijf aanwezig, ook wanneer de klant pas later beslist.' },
      { title: 'Professioneel beeld', text: 'Sterke posts in jullie eigen huisstijl.' },
      { title: 'Vertrouwen', text: 'Echte beelden en een actief kanaal verlagen de drempel.' },
    ],
    kanttekening: 'Sociale media zijn een groeiproces, geen garantie. Ze leveren zelden meteen aanvragen op maar bouwen op lange termijn vertrouwen.',
    slide1Subtitle: 'Een groeiproces, geen garantie.',
    slide1Cards: [
      { title: 'Bekender in de regio', text: 'Consistente zichtbaarheid bij jullie lokale doelgroep.' },
      { title: 'Organische groei', text: 'Een vast ritme houdt het kanaal actief, ook in drukke weken.' },
      { title: 'Meer aanvragen', text: 'Versterkt de conversie van jullie website en campagnes.' },
      { title: 'Top of mind', text: 'Jullie blijven in beeld tot het moment dat iemand kiest.' },
      { title: 'Professioneel beeld', text: 'Teksten en beelden sluiten volledig aan op jullie merk.' },
      { title: 'Vertrouwen', text: 'Wie regelmatig zichtbaar is, wordt sneller gekozen.' },
    ],
    slide2Rows: [
      { number: '01', label: 'Voorbereiden en filmen', items: ['Onderwerpen bepalen', 'Contentdag plannen', 'Beelden schieten', 'Lijn bewaken'] },
      { number: '02', label: 'Afwerken en plannen', items: ['Monteren en bewerken', 'Teksten schrijven', 'Ter goedkeuring voorleggen', 'Wekelijks inplannen'] },
      { number: '03', label: 'Opvolgen en bijsturen', items: ['Publicatie opvolgen', 'Resultaten meten', 'Maandrapport', 'Overleg en bijsturen'] },
    ],
    slide2Banner: 'Elke maand vaste posts op Instagram en Facebook, volledig ontzorgd voor één vast maandbedrag.',
    defaultPhoto: '/offerte-assets/warre-whiteboard-netwerkevent.jpg',
    planningNote: 'Contentdag dag 5, contentplanning 5 werkdagen later, eerste posts live dag 15 (zonder externe partner).',
  },
  SEO: {
    code: 'SEO',
    name: 'SEO & GEO (Gevonden in Google & AI)',
    defaultPrice: 299,
    billingType: 'monthly',
    unit: 'mnd',
    watIsHet:
      'SEO zorgt dat [klant] gevonden wordt in Google wanneer mensen zoeken naar wat jullie aanbieden. Met GEO zorgen we er ook voor dat AI-platformen zoals ChatGPT, Perplexity en Google AI jullie duidelijk kunnen lezen en noemen.',
    meerwaarde: [
      { title: 'Gevonden in Google', text: 'Structuur, titels en teksten scherp op echte zoektermen.' },
      { title: 'Gevonden in AI', text: 'Duidelijke gestructureerde pagina\'s voor ChatGPT en Google AI.' },
      { title: 'Meer bezoekers', text: 'Geen kost per klik: wat jullie opbouwen blijft werken.' },
      { title: 'Betere aanvragen', text: 'Bezoekers die bewust zoeken naar jullie diensten.' },
      { title: 'Lokaal zichtbaar', text: 'Sterk Google Bedrijfsprofiel en lokale vindbaarheid.' },
      { title: 'Groeit elke maand', text: 'Elke maand schaven we bij op basis van echte data.' },
    ],
    kanttekening: 'SEO vraagt tijd en resultaat komt na maanden, niet na weken. Posities in Google of antwoorden in AI kunnen we nooit garanderen.',
    slide1Subtitle: 'Geen belofte over posities. Wel elke maand sterker op basis van data.',
    slide1Cards: [
      { title: 'Gevonden in Google', text: 'Gericht op zoektermen waar jullie klanten echt op zoeken.' },
      { title: 'Gevonden in AI', text: 'Klaar voor ChatGPT, Perplexity en Google AI.' },
      { title: 'Meer bezoekers', text: 'Duurzaam verkeer zonder per klik te betalen.' },
      { title: 'Betere aanvragen', text: 'Mensen met een concrete vraag landen op de juiste pagina.' },
      { title: 'Lokaal zichtbaar', text: 'Optimaal Google Bedrijfsprofiel in jullie regio.' },
      { title: 'Groeit elke maand', text: 'Doorlopende opvolging en bijsturing.' },
    ],
    slide2Rows: [
      { number: '01', label: 'Fundament', items: ['Technische audit', 'Zoekwoordenkaart', 'On-page optimalisatie', 'Snelheid en structuur'] },
      { number: '02', label: 'Lokaal & AI', items: ['Google Bedrijfsprofiel', 'Lokale SEO-signalen', 'Gestructureerde data (GEO)', 'Antwoordklare pagina\'s'] },
      { number: '03', label: 'Elke maand', items: ['Posities opvolgen', 'Pagina\'s bijschaven', 'Kleine site-aanpassingen', 'Maandrapport'] },
    ],
    slide2Banner: 'Wat jullie krijgen: technische & inhoudelijke SEO-optimalisatie, kleine aanpassingen aan de site en een helder maandrapport.',
    defaultPhoto: '/offerte-assets/warre-cafe-laptop-grafiek.jpg',
  },
  FOTO: {
    code: 'FOTO',
    name: 'Fotografie en bedrijfsvideo',
    defaultPrice: 399,
    billingType: 'one_off',
    unit: 'halve dag',
    watIsHet:
      'Eigen beeld laat zien wie [klant] is en wat jullie kunnen. Wij komen ter plaatse voor een shoot, bewerken het materiaal en leveren af in alle formaten voor website, sociale media en presentaties.',
    meerwaarde: [
      { title: 'Vertrouwen', text: 'Echte mensen en echt werk overtuigen meer dan stockfoto\'s.' },
      { title: 'Eigen beeld', text: 'Een uitstraling die niemand anders kan kopiëren.' },
      { title: 'Herkenbaar', text: 'Beeld volledig afgestemd op jullie huisstijl.' },
      { title: 'Overal bruikbaar', text: 'Geleverd in square, landscape en portrait.' },
      { title: 'Professioneel', text: 'Scherp belicht, bewerkt en direct inzetbaar.' },
      { title: 'Een verhaal', text: 'Laat in één oogopslag zien waar jullie voor staan.' },
    ],
    kanttekening: 'De definitieve prijs hangt af van de duur van de shoot en montage. We stemmen dat vooraf duidelijk af.',
    slide1Subtitle: 'Eén shoot op locatie, maandenlang sterk beeld op elk kanaal.',
    slide1Cards: [
      { title: 'Vertrouwen', text: 'Echte gezichten en echt werk overtuigen sneller.' },
      { title: 'Eigen beeld', text: 'Weg van generieke stockbeelden.' },
      { title: 'Herkenbaar', text: 'Sluit naadloos aan op jullie website en socials.' },
      { title: 'Overal bruikbaar', text: 'Alle formaten voor site, Instagram, LinkedIn en drukwerk.' },
      { title: 'Professioneel', text: 'Zorgvuldig nabewerkt en direct klaar voor gebruik.' },
      { title: 'Een verhaal', text: 'Toont de sfeer en het vakmanschap van [klant].' },
    ],
    slide2Rows: [
      { number: '01', label: 'Voorbereiden', items: ['Doel en gebruik bepalen', 'Locatie kiezen', 'Afspraak plannen', 'Shotlist opstellen'] },
      { number: '02', label: 'Shooten en bewerken', items: ['Shoot op locatie', 'Montage of bewerking', 'Feedbackrondes', 'Kleur- en lichtafwerking'] },
      { number: '03', label: 'Opleveren', items: ['Square, landscape, portrait', 'Losse beelden apart', 'Klaar voor site en social', 'Direct inzetbaar'] },
    ],
    slide2Banner: 'Contentcreatie ter plaatse vanaf €399 per halve dag excl. btw.',
    defaultPhoto: '/offerte-assets/gerard-fotostudio-camera.jpg',
  },
  STRAT: {
    code: 'STRAT',
    name: 'Marktonderzoek en strategisch plan',
    defaultPrice: 0,
    billingType: 'one_off',
    unit: 'traject',
    watIsHet:
      'Voor een nieuw idee of een nieuwe markt onderzoeken we eerst of de vraag er is. We bekijken zoekvolumes, concurrentie en doelgroepen en vertalen dat naar een helder plan met kanalen, planning en budget.',
    meerwaarde: [
      { title: 'Weten of er vraag is', text: 'Beslissen met cijfers in plaats van buikgevoel.' },
      { title: 'Zicht op concurrentie', text: 'Zien waar kansen liggen en wie al actief is.' },
      { title: 'Zoekvolumes', text: 'Concrete data over wat jullie doelgroep zoekt.' },
      { title: 'Doelgroepen', text: 'Scherp beeld op wie jullie best eerst aanspreken.' },
      { title: 'Rol van AI', text: 'Kijken hoe AI jullie aanbod of zichtbaarheid versterkt.' },
      { title: 'Plan met kanalen', text: 'Heldere volgorde, kanalen en realistisch budget.' },
    ],
    kanttekening: 'Het onderzoek geeft een onderbouwd advies, geen garantie op het uiteindelijke resultaat.',
    slide1Subtitle: 'Eerst weten, dan investeren.',
    slide1Cards: [
      { title: 'Weten of er vraag is', text: 'Onderbouwde cijfers voor jullie investeren.' },
      { title: 'Zicht op concurrentie', text: 'Helder overzicht van andere spelers in de markt.' },
      { title: 'Zoekvolumes', text: 'Inzicht in concrete zoekvragen en seizoenspieken.' },
      { title: 'Doelgroepen', text: 'Wie bereiken we eerst en met welke boodschap.' },
      { title: 'Rol van AI', text: 'Kansen en risico\'s rond AI in jullie sector.' },
      { title: 'Plan met kanalen', text: 'Concreet actieplan met kanalen en budget.' },
    ],
    slide2Rows: [
      { number: '01', label: 'Onderzoeken', items: ['Vraag in de markt', 'Concurrentieanalyse', 'Zoekvolumes', 'Doelgroepen'] },
      { number: '02', label: 'Analyseren', items: ['Rol van AI', 'Kansen en risico\'s', 'Beste kanalen', 'Kosteninschatting'] },
      { number: '03', label: 'Plan', items: ['Kanalenkeuze', 'Budgetverdeling', 'Eerste stappen', 'Bespreking en overleg'] },
    ],
    slide2Banner: 'Onderbouwd strategisch plan als stevige basis voor lancering (prijs wordt bevestigd).',
    defaultPhoto: '/offerte-assets/warre-whiteboard-netwerkevent.jpg',
  },
};

function detectModuleCode(item: ServiceItem): string | null {
  const code = (item.code || '').toUpperCase();
  if (STUDIO_GRAAF_SKILL_MODULES[code]) return code;
  const hay = `${item.name} ${item.categoryId} ${item.id}`.toLowerCase();
  if (hay.includes('shop') || hay.includes('webshop') || hay.includes('e-commerce')) return 'SHOP';
  if (hay.includes('host') || hay.includes('onderhoud') || hay.includes('maintenance')) return 'HOST';
  if (hay.includes('web') || hay.includes('website') || hay.includes('site')) return 'WEB';
  if (hay.includes('ads') || hay.includes('advertentie') || hay.includes('meta') || hay.includes('google ads')) return 'ADS';
  if (hay.includes('brand') || hay.includes('huisstijl') || hay.includes('logo')) return 'BRAND';
  if (hay.includes('social') || hay.includes('instagram') || hay.includes('reel')) return 'SOC';
  if (hay.includes('seo') || hay.includes('geo')) return 'SEO';
  if (hay.includes('foto') || hay.includes('video') || hay.includes('shoot')) return 'FOTO';
  if (hay.includes('strat') || hay.includes('onderzoek')) return 'STRAT';
  return null;
}

function replaceClient(text: string, clientName: string): string {
  return text.replace(/\[klant\]/g, clientName || 'jullie bedrijf');
}

export function buildTermsBlocks(quote: QuoteData, minMonths = 3): { title: string; text: string }[] {
  const selected = (quote.items || []).filter((i) => i.selected);
  const hasMonthly = selected.some((i) => i.billingType === 'monthly');
  const hasYearly = selected.some((i) => i.billingType === 'yearly');
  const hasAds = selected.some((i) => detectModuleCode(i) === 'ADS');

  const blocks: { title: string; text: string }[] = [];

  if (hasMonthly || hasYearly) {
    let looptijd = '';
    let opzeggen = '';
    if (hasMonthly && hasYearly) {
      const mLooptijd = minMonths === 0 ? 'Geen minimale looptijd, maandelijks verlengbaar.' : `Minimum ${minMonths} maanden, daarna maandelijks verlengbaar.`;
      const mOpzeg = minMonths === 0 ? 'Maandelijks opzegbaar met 1 maand opzegtermijn.' : `Na de eerste ${minMonths} maanden maandelijks opzegbaar met 1 maand opzegtermijn.`;
      looptijd = `Maandelijkse diensten: ${mLooptijd} Jaarlijkse diensten: minimum 12 maanden, daarna jaarlijks verlengbaar.`;
      opzeggen = `Maandelijkse diensten: ${mOpzeg} Jaarlijkse diensten: opzegbaar tot 1 maand voor het einde van de lopende periode van 12 maanden.`;
    } else if (hasYearly) {
      looptijd = 'Minimum 12 maanden voor jaarlijkse diensten. Daarna jaarlijks verlengbaar.';
      opzeggen = 'Opzegbaar tot 1 maand voor het einde van de lopende periode van 12 maanden.';
    } else {
      looptijd = minMonths === 0
        ? 'Geen minimale looptijd. Maandelijkse diensten zijn maandelijks verlengbaar.'
        : `Minimum ${minMonths} maanden voor maandelijkse diensten. Daarna maandelijks verlengbaar.`;
      opzeggen = minMonths === 0
        ? 'Maandelijks opzegbaar met 1 maand opzegtermijn.'
        : `Na de eerste ${minMonths} maanden maandelijks opzegbaar met 1 maand opzegtermijn.`;
    }
    blocks.push({ title: 'Looptijd', text: looptijd });
    blocks.push({ title: 'Opzeggen', text: opzeggen });
  }

  let facturatie = 'Eenmalige projecten: 30% voorschot bij akkoord, 70% saldo bij finale oplevering, betaaltermijn 14 dagen.';
  if (hasMonthly && hasYearly) {
    facturatie += ' Maandelijkse diensten: per maand, begin van de maand. Jaarlijkse diensten: per jaar vooraf, op het begin van de periode.';
  } else if (hasYearly) {
    facturatie += ' Jaarlijkse diensten: per jaar vooraf, op het begin van de periode.';
  } else if (hasMonthly) {
    facturatie += ' Maandelijkse diensten: per maand, begin van de maand.';
  }
  blocks.push({ title: 'Facturatie', text: facturatie });

  if (hasAds) {
    blocks.push({
      title: 'Advertentiebudget',
      text: 'Niet inbegrepen. Google en Meta factureren rechtstreeks aan de klant.',
    });
  }

  blocks.push({
    title: 'Eigendom',
    text: 'Accounts, data, rapporten en website blijven eigendom van de klant. Bij stopzetting neemt de klant alles mee.',
  });

  blocks.push({
    title: 'Geldigheid',
    text: 'Dit voorstel is 30 dagen geldig. Alle bedragen zijn excl. btw.',
  });

  return blocks;
}

export function buildDefaultSlidesFromQuote(
  quote: QuoteData,
  options?: { minMonths?: number; externalPartner?: boolean }
): StudioGraafSlide[] {
  const clientName = quote.client?.companyName || 'Klant';
  const contactName = quote.client?.contactPerson || clientName;
  const minMonths = options?.minMonths ?? 3;
  const externalPartner = Boolean(options?.externalPartner);
  const selectedItems = (quote.items || []).filter((i) => i.selected);

  const slides: StudioGraafSlide[] = [];
  const usedPhotos = new Set<string>();

  const pickPhoto = (preferred: string): string => {
    if (!usedPhotos.has(preferred)) {
      usedPhotos.add(preferred);
      return preferred;
    }
    const fallback = STUDIO_GRAAF_PHOTOS.find((p) => !usedPhotos.has(p.path));
    if (fallback) {
      usedPhotos.add(fallback.path);
      return fallback.path;
    }
    return preferred;
  };

  // 1. Voorpagina (altijd donker, altijd duo-foto, geen datum!)
  slides.push({
    id: 'slide-cover',
    kind: 'cover',
    theme: 'dark',
    eyebrow: 'VOORSTEL OP MAAT',
    title: quote.projectName || `Voorstel voor ${clientName}`,
    subtitle: `Voor ${contactName}`,
    photo: pickPhoto('/offerte-assets/duo-loft-tablet.jpg'),
    photoSide: 'right',
  });

  // 2. Waar je staat en waar we heen gaan (lichte dia, 3 rijen x 3 kolommen)
  const serviceSummary = selectedItems.map((i) => i.name).slice(0, 3).join(', ') || 'Onze geselecteerde aanpak';
  slides.push({
    id: 'slide-situation',
    kind: 'situation',
    theme: 'light',
    eyebrow: 'SITUATIE & DOEL',
    title: 'Waar jullie staan en waar we heen gaan',
    subtitle: quote.projectSummary || `Concreet plan voor ${clientName} zonder overbodige omwegen.`,
    situationRows: [
      {
        vandaag: 'Online aanwezigheid en aanvragen vragen vandaag te veel losse opvolging.',
        doel: 'Een professionele uitstraling die structureel betere aanvragen oplevert.',
        hoe: serviceSummary,
      },
      {
        vandaag: 'Geen duidelijk overzicht van wat online werkt en wat blijft liggen.',
        doel: 'Meetbare groei met één vast aanspreekpunt en heldere rapportage.',
        hoe: 'Vaste aanpak, duidelijke mijlpalen en maandelijks overleg.',
      },
      {
        vandaag: 'Te weinig tijd om zelf alles op te volgen of technisch bij te houden.',
        doel: 'Volledige ontzorging terwijl alle accounts en data van jullie blijven.',
        hoe: 'Directe samenwerking met Warre en Gérard, korte lijnen.',
      },
    ],
  });

  // 3. Per gekozen module 2 dia's (HOST = 1 dia) — met live berekende prijzen uit geselecteerde diensten
  const fmtBannerEur = (n: number) =>
    '€' + new Intl.NumberFormat('nl-BE', { maximumFractionDigits: 0 }).format(Math.round(n || 0));

  const formatModuleBanner = (modItems: ServiceItem[], fallbackBanner: string): string => {
    if (!modItems || modItems.length === 0) return fallbackBanner;
    const names = modItems.map((i) => ((Number(i.quantity) || 1) > 1 ? `${i.quantity}× ${i.name}` : i.name));
    const oneOffSum = modItems
      .filter((i) => i.billingType === 'one_off' || i.billingType === 'hourly')
      .reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.quantity) || 1), 0);
    const monthlySum = modItems
      .filter((i) => i.billingType === 'monthly')
      .reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.quantity) || 1), 0);
    const yearlySum = modItems
      .filter((i) => i.billingType === 'yearly')
      .reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.quantity) || 1), 0);

    const priceParts: string[] = [];
    if (oneOffSum > 0) priceParts.push(`${fmtBannerEur(oneOffSum)} eenmalig`);
    if (monthlySum > 0) priceParts.push(`${fmtBannerEur(monthlySum)}/mnd`);
    if (yearlySum > 0) priceParts.push(`${fmtBannerEur(yearlySum)}/jaar`);

    const labelList = names.length <= 4 ? names.join(' · ') : `${names.slice(0, 3).join(' · ')} + ${names.length - 3} extra`;
    return priceParts.length > 0
      ? `Inbegrepen: ${labelList} — ${priceParts.join(' + ')} excl. btw.`
      : fallbackBanner;
  };

  const seenCodes = new Set<string>();
  const kanttekeningen: string[] = [];

  for (const item of selectedItems) {
    const code = detectModuleCode(item);
    if (code && seenCodes.has(code)) continue;
    if (code) seenCodes.add(code);

    const mod = code ? STUDIO_GRAAF_SKILL_MODULES[code] : null;
    if (mod && code) {
      const modItems = selectedItems.filter((i) => detectModuleCode(i) === code);
      const dynamicBanner = formatModuleBanner(modItems, replaceClient(mod.slide2Banner, clientName));
      kanttekeningen.push(replaceClient(mod.kanttekening, clientName));
      if (code === 'HOST') {
        slides.push({
          id: `slide-mod-${code}`,
          kind: 'host_single',
          theme: 'dark',
          eyebrow: 'HOSTING & ONDERHOUD',
          title: 'Wat er allemaal inzit',
          subtitle: replaceClient(mod.slide1Subtitle, clientName),
          photo: pickPhoto(mod.defaultPhoto),
          photoSide: 'right',
          cards: mod.slide1Cards.map((c) => ({ title: c.title, text: replaceClient(c.text, clientName) })),
          banner: dynamicBanner,
        });
      } else {
        slides.push({
          id: `slide-mod-${code}-1`,
          kind: 'service_value',
          theme: 'dark',
          eyebrow: mod.name.toUpperCase(),
          title: `Wat ${mod.name.toLowerCase()} oplevert`,
          subtitle: replaceClient(mod.slide1Subtitle, clientName),
          cards: mod.slide1Cards.map((c) => ({ title: c.title, text: replaceClient(c.text, clientName) })),
        });
        slides.push({
          id: `slide-mod-${code}-2`,
          kind: 'service_approach',
          theme: 'light',
          eyebrow: `${mod.name.toUpperCase()} · AANPAK`,
          title: 'Wat er allemaal inzit',
          rows: mod.slide2Rows,
          banner: dynamicBanner,
        });
      }
    } else {
      // Custom service item
      slides.push({
        id: `slide-custom-${item.id}`,
        kind: 'service_value',
        theme: 'dark',
        eyebrow: 'DIENST OP MAAT',
        title: item.name,
        subtitle: item.shortDescription || `Uitgewerkt op maat van ${clientName}.`,
        cards: (item.detailedScope && item.detailedScope.length > 0 ? item.detailedScope : ['Volledig uitgewerkt op maat', 'Duidelijke feedbackrondes', 'Oplevering klaar voor gebruik'])
          .slice(0, 6)
          .map((line, idx) => ({ title: `Onderdeel 0${idx + 1}`, text: line })),
      });
    }
  }

  // 4. Planning (geen vaste dagen indien externe partner!)
  const hasMonthly = selectedItems.some((i) => i.billingType === 'monthly' || i.billingType === 'yearly');
  const planningSteps = externalPartner
    ? [
        { step: '01', title: 'Start & intake', detail: 'Akkoord, kick-off en bepalen van richting en prioriteiten.' },
        { step: '02', title: 'Uitwerking & opnames', detail: 'Productie, ontwerp en uitwerking van alle afgesproken onderdelen.' },
        { step: '03', title: 'Livegang', detail: 'Controle, goedkeuring en lancering van de eerste onderdelen.' },
        { step: '04', title: 'Evaluatie', detail: 'Na 3 maanden bekijken we samen resultaten en bijsturing.' },
      ]
    : (quote.timelinePhases && quote.timelinePhases.length > 0
        ? quote.timelinePhases.map((p, idx) => ({
            step: `0${idx + 1}`,
            title: p.title,
            detail: `${p.duration ? `${p.duration} · ` : ''}${p.description}`,
          }))
        : [
            { step: 'DAG 0', title: 'Eerste meeting', detail: 'Kick-off met Gérard en Warre + vragenlijst op het klantenportaal.' },
            { step: 'DAG 10', title: 'Eerste oplevering', detail: 'Eerste volledige versie klaar om samen te bekijken.' },
            { step: 'DAG 15', title: 'Aanpassingsmeeting', detail: 'Feedback verwerken en puntjes op de i zetten.' },
            { step: 'DAG 20', title: 'Finale oplevering', detail: 'Livegang en overdracht. Abonnementen starten 1 maand nadien.' },
          ]);

  slides.push({
    id: 'slide-planning',
    kind: 'planning',
    theme: 'dark',
    eyebrow: hasMonthly ? 'PLANNING & RAPPORTAGE' : 'PLANNING',
    title: externalPartner ? 'Volgorde van de stappen' : 'Heldere planning, geen verrassingen',
    subtitle: hasMonthly
      ? 'Elke maand een helder rapport en overleg: wat we deden, wat het opleverde, waar het budget ging en wat we bijsturen.'
      : 'Werkdagen tellen vanaf de eerste meeting.',
    photo: pickPhoto('/offerte-assets/gerard-fotostudio-camera.jpg'),
    photoSide: 'left',
    planningSteps,
  });

  // 5. Wat we beloven en bespreken
  slides.push({
    id: 'slide-promises',
    kind: 'promises',
    theme: 'light',
    eyebrow: 'EERLIJK & TRANSPARANT',
    title: 'Wat we beloven en wat we bespreken',
    promisesLeft: [
      'Eén vast team: Warre en Gérard volgen alles persoonlijk op.',
      'Open en vaste prijzen voor elk afgesproken onderdeel.',
      'Alle accounts, website, data en rapporten blijven 100% van jullie.',
      'Heldere communicatie in gewone taal zonder jargon.',
    ],
    promisesRight:
      kanttekeningen.length > 0
        ? kanttekeningen
        : ['We beloven enkel wat meetbaar is en bespreken open wat extra tijd of input van jullie vraagt.'],
  });

  // 6. Investering
  slides.push({
    id: 'slide-investment',
    kind: 'investment',
    theme: 'dark',
    eyebrow: 'INVESTERING',
    title: `Investering voor ${clientName}`,
    subtitle: 'Alle bedragen zijn excl. btw. Eenmalig, maandelijks en jaarlijks duidelijk gescheiden.',
  });

  // 7. Afspraken
  slides.push({
    id: 'slide-terms',
    kind: 'terms',
    theme: 'light',
    eyebrow: 'VOORWAARDEN',
    title: 'Heldere afspraken, geen kleine lettertjes',
    termsBlocks: buildTermsBlocks(quote, minMonths),
  });

  // 8. Slotdia (altijd met duo-foto + logo's)
  const repName = quote.salesRepresentative?.name || 'Warre Geerts';
  const repEmail = quote.salesRepresentative?.email || 'warre@studio-graaf.be';
  slides.push({
    id: 'slide-closing',
    kind: 'closing',
    theme: 'dark',
    eyebrow: 'VOLGENDE STAPPEN',
    title: 'Zo gaan we verder',
    subtitle: `${repName} · ${repEmail}`,
    photo: pickPhoto('/offerte-assets/duo-klantgesprek-zetel.jpg'),
    photoSide: 'right',
    nextSteps: [
      'Akkoord op dit voorstel, mondeling of met digitale handtekening.',
      'Voorschot van 30% (bij eenmalige projecten) en inplannen van de eerste meeting.',
      externalPartner
        ? 'We starten direct met de voorbereiding en opvolging volgens de afgesproken stappen.'
        : 'De planning start, met finale oplevering na vier weken.',
    ],
  });

  // Strikte afwisseling donker / licht afdwingen van voorpagina (donker) tot slotdia!
  return slides.map((s, idx) => ({
    ...s,
    theme: idx % 2 === 0 ? 'dark' : 'light',
  }));
}
