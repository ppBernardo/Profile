/** Conteúdo da seção "Missão ativa": o app mobile da Ether Global num celular 3D e as vagas para novos contratos. */
import type { Lang } from '../i18n/messages';

export interface MissionStep {
  title: string;
  desc: string;
}

export interface MissionCopy {
  eyebrow: string;
  /** Linha fixa acima do título: contrato e período. */
  contract: string;
  /** Selo de disponibilidade, sempre visível. */
  open: string;
  /** Palavras da faixa que corre no rodapé da seção. */
  ticker: string[];
  /** Seis cenas: abertura, biometria, push, NFC, offline e vagas livres. */
  steps: [MissionStep, MissionStep, MissionStep, MissionStep, MissionStep, MissionStep];
  scroll: string;
  formats: string[];
  /** Áreas em que aceito contrato. */
  areas: string[];
  cta: string;
  ctaAlt: string;
  mailSubject: string;
  /** Textos dentro da tela do celular. */
  ui: {
    account: string;
    hidden: string;
    actions: [string, string, string, string];
    touch: string;
    unlocked: string;
    pushA: [string, string];
    pushB: [string, string];
    pushC: [string, string];
    nfcHold: string;
    nfcOk: string;
    offline: string;
    offlineItems: [string, string, string];
    saved: string;
    free: string;
    yours: string;
  };
}

/** Tecnologias da missão atual: iguais em todos os idiomas. */
export const MISSION_STACK = ['Next.js', 'React', 'TypeScript', 'Capacitor', 'PWA', 'Service Worker', 'Firebase FCM', 'NFC / HCE', 'Android', 'iOS'];

export const MISSION: Record<Lang, MissionCopy> = {
  pt: {
    eyebrow: 'missão ativa',
    contract: 'Ether Global Assets · nov 2026 – atual',
    open: 'aceitando novos contratos',
    ticker: ['aceito novos contratos', 'por hora', 'por projeto', 'web', 'mobile', 'back-end', 'engenharia de software', 'agenda aberta'],
    areas: ['Web', 'Mobile · Android e iOS', 'Back-end', 'Engenharia de software', 'Full stack'],
    steps: [
      {
        title: 'De site empacotado a app nativo.',
        desc: 'Na Ether Global, plataforma financeira global, cuido do front-end web em Next.js e levei o app para uma experiência nativa em Android e iOS, com Capacitor.',
      },
      {
        title: 'Biometria e PIN.',
        desc: 'Bloqueio e login por digital, Face ID, Touch ID e PIN — funcionando até sem rede.',
      },
      {
        title: 'Push que chega.',
        desc: 'Push notifications com Firebase Cloud Messaging e uma central de notificações, com o contrato de API definido junto ao backend.',
      },
      {
        title: 'Pagamento por aproximação.',
        desc: 'Pagar e cobrar encostando dois celulares, via NFC/HCE. Testado em aparelho real.',
      },
      {
        title: 'Funciona offline.',
        desc: 'Modo offline com service worker: o app abre e autentica por biometria mesmo sem conexão.',
      },
      {
        title: 'Aceito novos contratos.',
        desc: 'A agenda está aberta para web, mobile, back-end e engenharia de software. Contrate por hora ou por projeto: você traz o problema, eu entrego rodando — com escopo, prazo e valor combinados por escrito.',
      },
    ],
    scroll: 'role para explorar o app',
    formats: ['Por hora', 'Por projeto', 'Alocação mensal'],
    cta: 'propor um contrato',
    ctaAlt: 'ver contatos',
    mailSubject: 'Proposta de contrato',
    ui: {
      account: 'Conta digital',
      hidden: 'saldo oculto',
      actions: ['Pix', 'Cripto', 'Cartão', 'Taxas'],
      touch: 'toque para entrar',
      unlocked: 'desbloqueado',
      pushA: ['Pix recebido', 'Entrou na sua conta agora'],
      pushB: ['Cartão', 'Compra aprovada'],
      pushC: ['Segurança', 'Novo acesso por biometria'],
      nfcHold: 'aproxime os aparelhos',
      nfcOk: 'pagamento aprovado',
      offline: 'sem conexão',
      offlineItems: ['Sessão', 'Biometria', 'Telas do app'],
      saved: 'no aparelho',
      free: 'livre',
      yours: 'seu app',
    },
  },
  en: {
    eyebrow: 'active mission',
    contract: 'Ether Global Assets · Nov 2026 – present',
    open: 'taking on new contracts',
    ticker: ['taking on new contracts', 'hourly', 'per project', 'web', 'mobile', 'back end', 'software engineering', 'schedule open'],
    areas: ['Web', 'Mobile · Android and iOS', 'Back end', 'Software engineering', 'Full stack'],
    steps: [
      {
        title: 'From a wrapped website to a native app.',
        desc: 'At Ether Global, a global financial platform, I build the Next.js web front end and took the app to a native experience on Android and iOS, with Capacitor.',
      },
      {
        title: 'Biometrics and PIN.',
        desc: 'Lock and login by fingerprint, Face ID, Touch ID and PIN — working even without a network.',
      },
      {
        title: 'Push that lands.',
        desc: 'Push notifications with Firebase Cloud Messaging and a notification center, with the API contract defined together with the back end.',
      },
      {
        title: 'Tap to pay.',
        desc: 'Pay and charge by tapping two phones together, via NFC/HCE. Tested on a real device.',
      },
      {
        title: 'Works offline.',
        desc: 'Offline mode with a service worker: the app opens and authenticates by biometrics even with no connection.',
      },
      {
        title: 'Taking on new contracts.',
        desc: 'My schedule is open for web, mobile, back end and software engineering. Hire me by the hour or per project: you bring the problem, I ship it running — with scope, deadline and price agreed in writing.',
      },
    ],
    scroll: 'scroll to explore the app',
    formats: ['Hourly', 'Per project', 'Monthly allocation'],
    cta: 'propose a contract',
    ctaAlt: 'see contacts',
    mailSubject: 'Contract proposal',
    ui: {
      account: 'Digital account',
      hidden: 'balance hidden',
      actions: ['Pix', 'Crypto', 'Card', 'Fees'],
      touch: 'touch to sign in',
      unlocked: 'unlocked',
      pushA: ['Pix received', 'Just landed in your account'],
      pushB: ['Card', 'Purchase approved'],
      pushC: ['Security', 'New biometric sign-in'],
      nfcHold: 'hold the phones together',
      nfcOk: 'payment approved',
      offline: 'no connection',
      offlineItems: ['Session', 'Biometrics', 'App screens'],
      saved: 'on device',
      free: 'open',
      yours: 'your app',
    },
  },
  es: {
    eyebrow: 'misión activa',
    contract: 'Ether Global Assets · nov 2026 – actual',
    open: 'acepto nuevos contratos',
    ticker: ['acepto nuevos contratos', 'por hora', 'por proyecto', 'web', 'mobile', 'back-end', 'ingeniería de software', 'agenda abierta'],
    areas: ['Web', 'Mobile · Android e iOS', 'Back-end', 'Ingeniería de software', 'Full stack'],
    steps: [
      {
        title: 'De sitio empaquetado a app nativa.',
        desc: 'En Ether Global, plataforma financiera global, me encargo del front-end web en Next.js y llevé la app a una experiencia nativa en Android e iOS, con Capacitor.',
      },
      {
        title: 'Biometría y PIN.',
        desc: 'Bloqueo e inicio de sesión con huella, Face ID, Touch ID y PIN — funcionando incluso sin red.',
      },
      {
        title: 'Push que llega.',
        desc: 'Notificaciones push con Firebase Cloud Messaging y un centro de notificaciones, con el contrato de API definido junto al backend.',
      },
      {
        title: 'Pago por proximidad.',
        desc: 'Pagar y cobrar acercando dos celulares, vía NFC/HCE. Probado en un dispositivo real.',
      },
      {
        title: 'Funciona offline.',
        desc: 'Modo offline con service worker: la app abre y autentica por biometría incluso sin conexión.',
      },
      {
        title: 'Acepto nuevos contratos.',
        desc: 'Mi agenda está abierta para web, mobile, back-end e ingeniería de software. Contrátame por hora o por proyecto: tú traes el problema, yo lo entrego funcionando — con alcance, plazo y precio acordados por escrito.',
      },
    ],
    scroll: 'desliza para explorar la app',
    formats: ['Por hora', 'Por proyecto', 'Asignación mensual'],
    cta: 'proponer un contrato',
    ctaAlt: 'ver contactos',
    mailSubject: 'Propuesta de contrato',
    ui: {
      account: 'Cuenta digital',
      hidden: 'saldo oculto',
      actions: ['Pix', 'Cripto', 'Tarjeta', 'Tasas'],
      touch: 'toca para entrar',
      unlocked: 'desbloqueado',
      pushA: ['Pix recibido', 'Acaba de entrar en tu cuenta'],
      pushB: ['Tarjeta', 'Compra aprobada'],
      pushC: ['Seguridad', 'Nuevo acceso por biometría'],
      nfcHold: 'acerca los dispositivos',
      nfcOk: 'pago aprobado',
      offline: 'sin conexión',
      offlineItems: ['Sesión', 'Biometría', 'Pantallas de la app'],
      saved: 'en el dispositivo',
      free: 'libre',
      yours: 'tu app',
    },
  },
};
