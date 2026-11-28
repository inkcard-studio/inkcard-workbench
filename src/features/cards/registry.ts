import type {
  CardLayout,
  CardPlugin,
  Orientation,
  ScreenMatcher,
  ScreenProfile,
  TemplateDef,
  TemplateField,
} from "~/types";

export function defineCardPlugin(plugin: CardPlugin): CardPlugin {
  return plugin;
}

/**
 * Adapts a single-render legacy TemplateDef into a standard CardPlugin.
 * Keeps existing cards 100% compatible while allowing per-screen layout upgrades anytime.
 */
export function fromLegacyTemplate(tpl: TemplateDef): CardPlugin {
  const match: ScreenMatcher = tpl.supportedScreens ? [...tpl.supportedScreens] : () => true;
  return {
    id: tpl.id,
    category: tpl.category,
    icon: tpl.icon,
    title: tpl.title,
    desc: tpl.desc,
    badge: tpl.badge,
    defaultOrientation: tpl.defaultOrientation,
    capabilities:
      tpl.isPhoto || tpl.isDraw || tpl.qrDecodeField
        ? {
            photo: tpl.isPhoto,
            draw: tpl.isDraw,
            qrDecodeField: tpl.qrDecodeField,
          }
        : undefined,
    defaults: tpl.defaults,
    presets: tpl.presets,
    fields: tpl.fields,
    layouts: [
      {
        id: "default",
        label: "标准布局",
        match,
        defaultOrientation: tpl.defaultOrientation,
        render({ ctx, width, height, values, extras }) {
          tpl.render(ctx, width, height, values, extras);
        },
      },
    ],
  };
}

export function matchesScreen(match: ScreenMatcher, screen: ScreenProfile): boolean {
  if (typeof match === "function") {
    return match(screen);
  }
  return match.includes(screen.id);
}

export function getMatchingLayouts(plugin: CardPlugin, screen: ScreenProfile): CardLayout[] {
  return plugin.layouts.filter((layout) => matchesScreen(layout.match, screen));
}

export function isCardSupportedOnScreen(plugin: CardPlugin, screen: ScreenProfile): boolean {
  return getMatchingLayouts(plugin, screen).length > 0;
}

export function resolveCardLayout(
  plugin: CardPlugin,
  screen: ScreenProfile,
  preferredLayoutId?: string,
): CardLayout | undefined {
  const matched = getMatchingLayouts(plugin, screen);
  if (matched.length === 0) return undefined;
  if (preferredLayoutId) {
    const exact = matched.find((l) => l.id === preferredLayoutId);
    if (exact) return exact;
  }
  return matched[0];
}

export function resolveCardOrientation(
  plugin: CardPlugin,
  layout: CardLayout | undefined,
  preferred?: Orientation,
): Orientation {
  const allowed = layout?.orientations;
  const fallback = layout?.defaultOrientation ?? plugin.defaultOrientation;
  if (preferred && (!allowed || allowed.includes(preferred))) {
    return preferred;
  }
  if (allowed && allowed.length > 0 && !allowed.includes(fallback)) {
    return allowed[0];
  }
  return fallback;
}

export function getCardFields(plugin: CardPlugin, layout?: CardLayout): TemplateField[] {
  if (!layout?.extraFields?.length) return plugin.fields;
  const seen = new Set(plugin.fields.map((f) => f.key));
  const extra = layout.extraFields.filter((f) => !seen.has(f.key));
  return [...plugin.fields, ...extra];
}

export class CardRegistry {
  private readonly plugins = new Map<string, CardPlugin>();

  register(plugin: CardPlugin): this {
    this.plugins.set(plugin.id, plugin);
    return this;
  }

  registerAll(list: CardPlugin[]): this {
    for (const plugin of list) {
      this.register(plugin);
    }
    return this;
  }

  getAll(): CardPlugin[] {
    return Array.from(this.plugins.values());
  }

  getById(id: string | undefined): CardPlugin | undefined {
    if (!id) return undefined;
    return this.plugins.get(id);
  }

  getSupportedForScreen(screen: ScreenProfile): CardPlugin[] {
    return this.getAll().filter((plugin) => isCardSupportedOnScreen(plugin, screen));
  }

  clear(): void {
    this.plugins.clear();
  }
}

export const cardRegistry = new CardRegistry();
