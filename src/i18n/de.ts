/**
 * All UI texts (German). No hard-coded strings in JSX.
 * Keep keys stable so an English file can be added later.
 */
export const de = {
  app: {
    name: 'Schema-Lupe',
    tagline: 'Abrechnungsschemen und PCRs lesbar machen, für SAP HCM',
  },
  shell: {
    navigation: 'Navigation',
    diagram: 'Diagramm',
    details: 'Details',
    emptyNavigation: 'Noch keine Datei geladen.',
    emptyDetails: 'Element im Diagramm auswählen, um Details zu sehen.',
  },
  emptyState: {
    title: 'RPDASC00-Export hierher ziehen',
    hint: 'Die Datei wird nur in deinem Browser gelesen. Nichts wird hochgeladen.',
  },
  theme: {
    toggle: 'Farbmodus wechseln',
    light: 'Hell',
    dark: 'Dunkel',
    system: 'System',
  },
} as const
