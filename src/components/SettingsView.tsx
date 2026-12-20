import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  LayoutTemplate,
  Lock,
  Moon,
  Palette,
  PlayCircle,
  RotateCcw,
  Save,
  Sun,
} from 'lucide-react';
import {
  DEFAULT_USER_SETTINGS,
  isLightTheme,
  type AccentId,
  type DensityId,
  type FeedLayoutId,
  type FontId,
  type FontSizeId,
  type RadiusId,
  type ThemeId,
  type UserSettings,
} from '../types/app';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: UserSettings;
  signedIn: boolean;
  saving: boolean;
  onChange: (next: UserSettings) => void;
  onSaveRemote: (next: UserSettings) => void;
  onReset: () => void;
  onBack?: () => void;
}

type SettingsSection = 'aparencia' | 'layout' | 'player' | 'privacidade';

const THEME_LABELS: Record<ThemeId, string> = {
  claro: 'Gelo Claro',
  neve: 'Branco Puro',
  creme: 'Creme',
  menta: 'Névoa Menta',
  noite: 'Azul Noite',
  oceano: 'Oceano',
  grafite: 'Grafite',
  amoled: 'Preto OLED',
};

const LIGHT_THEME_OPTIONS: {
  value: ThemeId;
  label: string;
  bgClass: string;
  barClass: string;
  lineClass: string;
}[] = [
  {
    value: 'claro',
    label: 'Gelo Claro',
    bgClass: 'bg-[#f8fbff]',
    barClass: 'bg-[#f1f5fe]',
    lineClass: 'bg-[#334155]/30',
  },
  {
    value: 'neve',
    label: 'Branco Puro',
    bgClass: 'bg-[#ffffff]',
    barClass: 'bg-[#f6f7f9]',
    lineClass: 'bg-[#111318]/25',
  },
  {
    value: 'creme',
    label: 'Creme',
    bgClass: 'bg-[#fdfbf7]',
    barClass: 'bg-[#f6f2ea]',
    lineClass: 'bg-[#53483b]/30',
  },
  {
    value: 'menta',
    label: 'Névoa Menta',
    bgClass: 'bg-[#f7fdfb]',
    barClass: 'bg-[#eaf6f1]',
    lineClass: 'bg-[#355447]/30',
  },
];

const DARK_THEME_OPTIONS: {
  value: ThemeId;
  label: string;
  bgClass: string;
  barClass: string;
  lineClass: string;
}[] = [
  {
    value: 'noite',
    label: 'Azul Noite',
    bgClass: 'bg-[#080e1a]',
    barClass: 'bg-[#0f1729]',
    lineClass: 'bg-[#b4c2d9]/40',
  },
  {
    value: 'oceano',
    label: 'Oceano',
    bgClass: 'bg-[#041326]',
    barClass: 'bg-[#08203c]',
    lineClass: 'bg-[#a8c7e8]/40',
  },
  {
    value: 'grafite',
    label: 'Grafite',
    bgClass: 'bg-[#111214]',
    barClass: 'bg-[#191b1f]',
    lineClass: 'bg-[#b8bcc6]/40',
  },
  {
    value: 'amoled',
    label: 'Preto OLED',
    bgClass: 'bg-[#000000]',
    barClass: 'bg-[#0f131b]',
    lineClass: 'bg-[#b3c0d4]/40',
  },
];

const ACCENT_LABELS: Record<AccentId, string> = {
  cobalto: 'Cobalto',
  celeste: 'Celeste',
  safira: 'Safira',
  indigo: 'Índigo',
  esmeralda: 'Esmeralda',
  turquesa: 'Turquesa',
  violeta: 'Violeta',
  rosa: 'Rosa',
  coral: 'Coral',
  ambar: 'Âmbar',
};

const ACCENT_OPTIONS: { value: AccentId; label: string; dotClass: string; group: 'azul' | 'outros' }[] = [
  { value: 'cobalto', label: 'Cobalto', dotClass: 'bg-[#1d63ff]', group: 'azul' },
  { value: 'celeste', label: 'Celeste', dotClass: 'bg-[#0284c7]', group: 'azul' },
  { value: 'safira', label: 'Safira', dotClass: 'bg-[#2563eb]', group: 'azul' },
  { value: 'indigo', label: 'Índigo', dotClass: 'bg-[#4f46e5]', group: 'azul' },
  { value: 'esmeralda', label: 'Esmeralda', dotClass: 'bg-[#059669]', group: 'outros' },
  { value: 'turquesa', label: 'Turquesa', dotClass: 'bg-[#0d9488]', group: 'outros' },
  { value: 'violeta', label: 'Violeta', dotClass: 'bg-[#7c3aed]', group: 'outros' },
  { value: 'rosa', label: 'Rosa', dotClass: 'bg-[#e11d48]', group: 'outros' },
  { value: 'coral', label: 'Coral', dotClass: 'bg-[#ea580c]', group: 'outros' },
  { value: 'ambar', label: 'Âmbar', dotClass: 'bg-[#d97706]', group: 'outros' },
];

const FONT_LABELS: Record<FontId, string> = {
  jakarta: 'Jakarta',
  dm: 'DM Sans',
  serif: 'Lora Serif',
  mono: 'Mono',
  system: 'Sistema',
};

const FONT_SIZE_LABELS: Record<FontSizeId, string> = {
  compacto: 'Compacto',
  normal: 'Normal',
  grande: 'Grande',
  extra: 'Extra',
};

const RADIUS_LABELS: Record<RadiusId, string> = {
  reto: 'Reto',
  suave: 'Suave',
  arredondado: 'Arredondado',
};

const LAYOUT_LABELS: Record<FeedLayoutId, string> = {
  imersivo: 'Imersivo',
  compacto: 'Compacto',
  cinema: 'Cinema',
};

const DENSITY_LABELS: Record<DensityId, string> = {
  confortavel: 'Confortável',
  compacta: 'Compacta',
};

const SECTION_KEYS: Record<SettingsSection, (keyof UserSettings)[]> = {
  aparencia: ['theme', 'accent', 'font', 'fontSize', 'radius'],
  layout: ['feedLayout', 'actionRailPosition', 'density', 'showCounts', 'reducedMotion'],
  player: ['autoplay', 'startMuted', 'loopVideo', 'playbackRate'],
  privacidade: ['isPrivate', 'allowComments', 'saveHistory'],
};

const SECTIONS: {
  id: SettingsSection;
  title: string;
  description: string;
  count: number;
  icon: React.ComponentType<{ className?: string }>;
  summary: (s: UserSettings) => string;
}[] = [
  {
    id: 'aparencia',
    title: 'Aparência e tema',
    description: 'Modo claro ou escuro, temas, cor principal, fonte, tamanho e cantos.',
    count: 6,
    icon: Palette,
    summary: (s) =>
      `${isLightTheme(s.theme) ? 'Claro' : 'Escuro'} · ${THEME_LABELS[s.theme]} · ${ACCENT_LABELS[s.accent]} · ${FONT_LABELS[s.font]}`,
  },
  {
    id: 'layout',
    title: 'Layout e navegação',
    description: 'Formato do feed, lado dos botões, densidade e animações.',
    count: 5,
    icon: LayoutTemplate,
    summary: (s) =>
      `${LAYOUT_LABELS[s.feedLayout]} · ${s.actionRailPosition === 'direita' ? 'Direita' : 'Esquerda'} · ${DENSITY_LABELS[s.density]}`,
  },
  {
    id: 'player',
    title: 'Player de vídeo',
    description: 'Reprodução automática, áudio inicial, loop e velocidade.',
    count: 4,
    icon: PlayCircle,
    summary: (s) =>
      `${s.autoplay ? 'Autoplay' : 'Manual'} · ${s.startMuted ? 'Mudo' : 'Com som'} · ${s.loopVideo ? 'Loop' : '1x só'} · ${s.playbackRate}x`,
  },
  {
    id: 'privacidade',
    title: 'Privacidade e conta',
    description: 'Visibilidade do perfil, comentários e histórico assistido.',
    count: 3,
    icon: Lock,
    summary: (s) =>
      `${s.isPrivate ? 'Privado' : 'Público'} · ${s.allowComments ? 'Comentários ativos' : 'Sem comentários'} · ${s.saveHistory ? 'Histórico ativo' : 'Sem histórico'}`,
  },
];

export function SettingsView({
  settings,
  signedIn,
  saving,
  onChange,
  onSaveRemote,
  onReset,
  onBack,
}: SettingsViewProps) {
  const [activeSection, setActiveSection] = useState<SettingsSection | null>(null);
  const [lastLightTheme, setLastLightTheme] = useState<ThemeId>(() =>
    isLightTheme(settings.theme) ? settings.theme : 'neve'
  );
  const [lastDarkTheme, setLastDarkTheme] = useState<ThemeId>(() =>
    isLightTheme(settings.theme) ? 'noite' : settings.theme
  );

  function update<K extends keyof UserSettings>(key: K, value: UserSettings[K]) {
    if (key === 'theme') {
      const nextTheme = value as ThemeId;
      if (isLightTheme(nextTheme)) setLastLightTheme(nextTheme);
      else setLastDarkTheme(nextTheme);
    }
    onChange({ ...settings, [key]: value });
  }

  function switchMode(mode: 'light' | 'dark') {
    if (mode === 'light') {
      update('theme', isLightTheme(settings.theme) ? settings.theme : lastLightTheme);
    } else {
      update('theme', isLightTheme(settings.theme) ? lastDarkTheme : settings.theme);
    }
  }

  function resetSection(sectionId: SettingsSection) {
    const next = { ...settings };
    for (const key of SECTION_KEYS[sectionId]) {
      (next as Record<string, unknown>)[key] = DEFAULT_USER_SETTINGS[key];
    }
    onChange(next);
  }

  const currentMeta = activeSection
    ? SECTIONS.find((item) => item.id === activeSection) || null
    : null;

  // DEDICATED SUB-MENU SCREEN FOR A SINGLE SECTION
  if (activeSection && currentMeta) {
    const Icon = currentMeta.icon;
    return (
      <div className="max-w-2xl mx-auto min-h-[100dvh] pb-24 lg:pb-12">
        <header className="sticky top-0 z-20 h-14 px-3 sm:px-6 flex items-center gap-2 bg-[var(--bg-canvas)]/95 backdrop-blur-sm border-b border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setActiveSection(null)}
            aria-label="Voltar para Configurações"
            className="w-10 h-10 -ml-1 flex items-center justify-center text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 min-w-0 flex items-center gap-2">
            <Icon className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
              {currentMeta.title}
            </h1>
          </div>
          {signedIn && (
            <button
              type="button"
              disabled={saving}
              onClick={() => onSaveRemote(settings)}
              className="h-9 px-3 text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 rounded-[var(--radius-control)] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          )}
        </header>

        <div className="px-4 sm:px-6 pt-4 space-y-6">
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            {currentMeta.description}
          </p>

          <section className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {activeSection === 'aparencia' && (
              <>
                <div className="py-5 space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Modo de aparência
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Alterne rapidamente entre o modo claro e o modo escuro.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => switchMode('light')}
                      className={`h-11 px-4 text-sm font-semibold rounded-[var(--radius-control)] border flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        isLightTheme(settings.theme)
                          ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Sun className="w-4 h-4" /> Modo claro
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('dark')}
                      className={`h-11 px-4 text-sm font-semibold rounded-[var(--radius-control)] border flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        !isLightTheme(settings.theme)
                          ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Moon className="w-4 h-4" /> Modo escuro
                    </button>
                  </div>
                </div>

                <div className="py-5 space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Tema de cores
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Escolha entre 4 temas claros e 4 temas escuros.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Temas claros
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {LIGHT_THEME_OPTIONS.map((opt) => (
                        <ThemeCard
                          key={opt.value}
                          option={opt}
                          selected={settings.theme === opt.value}
                          onSelect={() => update('theme', opt.value)}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Temas escuros
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {DARK_THEME_OPTIONS.map((opt) => (
                        <ThemeCard
                          key={opt.value}
                          option={opt}
                          selected={settings.theme === opt.value}
                          onSelect={() => update('theme', opt.value)}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="py-5 space-y-3.5">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Cor principal
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Personalize botões, ícones ativos, links e barra de progresso.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Tons de azul
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {ACCENT_OPTIONS.filter((o) => o.group === 'azul').map((opt) => (
                        <AccentChip
                          key={opt.value}
                          option={opt}
                          selected={settings.accent === opt.value}
                          onSelect={() => update('accent', opt.value)}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Outras cores
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {ACCENT_OPTIONS.filter((o) => o.group === 'outros').map((opt) => (
                        <AccentChip
                          key={opt.value}
                          option={opt}
                          selected={settings.accent === opt.value}
                          onSelect={() => update('accent', opt.value)}
                        />
                      ))}
                    </div>
                  </div>
                </div>
                <div className="py-5">
                  <OptionGroup<FontId>
                    label="Família de fonte"
                    description="Escolha a tipografia de textos, menus e legendas."
                    value={settings.font}
                    onChange={(v) => update('font', v)}
                    options={[
                      { value: 'jakarta', label: 'Jakarta' },
                      { value: 'dm', label: 'DM Sans' },
                      { value: 'serif', label: 'Lora Serif' },
                      { value: 'mono', label: 'Mono' },
                      { value: 'system', label: 'Sistema' },
                    ]}
                  />
                </div>
                <div className="py-5">
                  <OptionGroup<FontSizeId>
                    label="Tamanho da fonte"
                    description="Ajusta a escala global para facilitar a leitura no celular."
                    value={settings.fontSize}
                    onChange={(v) => update('fontSize', v)}
                    options={[
                      { value: 'compacto', label: 'Compacto' },
                      { value: 'normal', label: 'Normal' },
                      { value: 'grande', label: 'Grande' },
                      { value: 'extra', label: 'Extra' },
                    ]}
                  />
                </div>
                <div className="py-5">
                  <OptionGroup<RadiusId>
                    label="Estilo dos cantos"
                    description="Define o arredondamento de botões, campos e controles."
                    value={settings.radius}
                    onChange={(v) => update('radius', v)}
                    options={[
                      { value: 'reto', label: 'Reto' },
                      { value: 'suave', label: 'Suave' },
                      { value: 'arredondado', label: 'Arredondado' },
                    ]}
                  />
                </div>
              </>
            )}

            {activeSection === 'layout' && (
              <>
                <div className="py-5">
                  <OptionGroup<FeedLayoutId>
                    label="Layout do feed vertical"
                    description="Alterna entre tela cheia imersiva, moldura compacta ou cinema."
                    value={settings.feedLayout}
                    onChange={(v) => update('feedLayout', v)}
                    options={[
                      { value: 'imersivo', label: 'Imersivo' },
                      { value: 'compacto', label: 'Compacto' },
                      { value: 'cinema', label: 'Cinema' },
                    ]}
                  />
                </div>
                <div className="py-5">
                  <OptionGroup
                    label="Posição da barra de ações"
                    description="Ideal para uso confortável com uma mão (destro ou canhoto)."
                    value={settings.actionRailPosition}
                    onChange={(v) => update('actionRailPosition', v)}
                    options={[
                      { value: 'direita', label: 'Direita' },
                      { value: 'esquerda', label: 'Esquerda' },
                    ]}
                  />
                </div>
                <div className="py-5">
                  <OptionGroup<DensityId>
                    label="Densidade da interface"
                    description="Ajusta o espaçamento entre itens de listas e painéis."
                    value={settings.density}
                    onChange={(v) => update('density', v)}
                    options={[
                      { value: 'confortavel', label: 'Confortável' },
                      { value: 'compacta', label: 'Compacta' },
                    ]}
                  />
                </div>
                <div className="py-4">
                  <ToggleRow
                    label="Mostrar contadores no feed"
                    description="Exibe números de curtidas, comentários e compartilhamentos."
                    checked={settings.showCounts}
                    onChange={(v) => update('showCounts', v)}
                  />
                </div>
                <div className="py-4">
                  <ToggleRow
                    label="Reduzir animações"
                    description="Minimiza movimentos contínuos e transições para economizar bateria."
                    checked={settings.reducedMotion}
                    onChange={(v) => update('reducedMotion', v)}
                  />
                </div>
              </>
            )}

            {activeSection === 'player' && (
              <>
                <div className="py-4">
                  <ToggleRow
                    label="Reprodução automática"
                    description="Inicia o vídeo automaticamente ao rolar para ele no feed."
                    checked={settings.autoplay}
                    onChange={(v) => update('autoplay', v)}
                  />
                </div>
                <div className="py-4">
                  <ToggleRow
                    label="Iniciar vídeos no mudo"
                    description="Mantém o áudio silenciado até você tocar no botão de volume."
                    checked={settings.startMuted}
                    onChange={(v) => update('startMuted', v)}
                  />
                </div>
                <div className="py-4">
                  <ToggleRow
                    label="Repetir vídeo em loop"
                    description="Reinicia automaticamente quando o vídeo chega ao final."
                    checked={settings.loopVideo}
                    onChange={(v) => update('loopVideo', v)}
                  />
                </div>
                <div className="py-5">
                  <OptionGroup
                    label="Velocidade padrão"
                    description="Define a velocidade inicial aplicada pelo player."
                    value={String(settings.playbackRate)}
                    onChange={(v) => update('playbackRate', Number(v))}
                    options={[
                      { value: '0.75', label: '0.75x' },
                      { value: '1', label: '1x' },
                      { value: '1.25', label: '1.25x' },
                      { value: '1.5', label: '1.5x' },
                      { value: '2', label: '2x' },
                    ]}
                  />
                </div>
              </>
            )}

            {activeSection === 'privacidade' && (
              <>
                <div className="py-4">
                  <ToggleRow
                    label="Perfil privado"
                    description="Restringe o acesso público direto às informações da sua conta."
                    checked={settings.isPrivate}
                    onChange={(v) => update('isPrivate', v)}
                  />
                </div>
                <div className="py-4">
                  <ToggleRow
                    label="Permitir comentários"
                    description="Autoriza outros usuários a comentar nos seus vídeos publicados."
                    checked={settings.allowComments}
                    onChange={(v) => update('allowComments', v)}
                  />
                </div>
                <div className="py-4">
                  <ToggleRow
                    label="Salvar histórico de vídeos assistidos"
                    description="Registra os vídeos vistos na sua aba privada de histórico."
                    checked={settings.saveHistory}
                    onChange={(v) => update('saveHistory', v)}
                  />
                </div>
              </>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => resetSection(activeSection)}
              className="h-10 px-3.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restaurar esta seção
            </button>
            <p className="text-xs text-[var(--text-muted)]">
              Alterações aplicadas na hora{signedIn ? ' · salve para sincronizar.' : '.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  // MAIN SETTINGS MENU LIST
  return (
    <div className="max-w-2xl mx-auto min-h-[100dvh] pb-24 lg:pb-12">
      <header className="sticky top-0 z-20 h-14 px-3 sm:px-6 flex items-center gap-2 bg-[var(--bg-canvas)]/95 backdrop-blur-sm border-b border-[var(--border-subtle)]">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="lg:hidden w-10 h-10 -ml-1 flex items-center justify-center text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
        <h1 className="flex-1 text-lg sm:text-xl font-bold tracking-tight truncate">
          Configurações
        </h1>
        {signedIn && (
          <button
            type="button"
            disabled={saving}
            onClick={() => onSaveRemote(settings)}
            className="h-9 px-3.5 text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 rounded-[var(--radius-control)] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
        )}
      </header>

      <div className="pt-2">
        <p className="px-4 sm:px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Menus de personalização (18 ajustes)
        </p>

        <nav
          aria-label="Seções de configurações"
          className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]"
        >
          {SECTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className="w-full px-4 sm:px-6 py-4 flex items-center gap-3.5 text-left hover:bg-[var(--bg-surface)] active:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-[var(--radius-control)] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {item.title}
                    </p>
                    <span className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums shrink-0">
                      {item.count} itens
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                    {item.summary(settings)}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 shrink-0 text-[var(--text-muted)]" />
              </button>
            );
          })}
          <PWAInstallButton variant="row" />
        </nav>

        <div className="px-4 sm:px-6 pt-6 space-y-4">
          <button
            type="button"
            onClick={onReset}
            className="w-full h-11 px-4 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)] rounded-[var(--radius-control)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Restaurar todas as configurações padrão
          </button>

          <p className="text-xs text-[var(--text-muted)] text-center">
            Preferências aplicadas instantaneamente neste aparelho
            {signedIn ? ' e sincronizadas com sua conta quando você salvar.' : '.'}
          </p>
        </div>
      </div>
    </div>
  );
}

function OptionGroup<T extends string>({
  label,
  description,
  value,
  options,
  onChange,
}: {
  label: string;
  description: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">{label}</h3>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">{description}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`h-10 px-4 text-xs font-medium rounded-[var(--radius-control)] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              value === opt.value
                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[var(--text-primary)]">{label}</p>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-12 h-7 rounded-full shrink-0 transition-colors cursor-pointer border ${
          checked
            ? 'bg-[var(--accent)] border-[var(--accent)]'
            : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
        }`}
      >
        <span
          className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

function ThemeCard({
  option,
  selected,
  onSelect,
}: {
  option: { value: ThemeId; label: string; bgClass: string; barClass: string; lineClass: string };
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`p-2 rounded-[var(--radius-control)] border text-left transition-colors cursor-pointer space-y-2 ${
        selected
          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-muted)]'
      }`}
    >
      <div
        className={`relative h-11 w-full rounded-[6px] border border-black/10 overflow-hidden p-1.5 flex flex-col justify-between ${option.bgClass}`}
      >
        <div className={`h-2 w-8 rounded-full ${option.lineClass}`} />
        <div className={`h-3 w-full rounded-[3px] flex items-center gap-1 px-1 ${option.barClass}`}>
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
          <span className={`h-1 w-6 rounded-full ${option.lineClass}`} />
        </div>
        {selected && (
          <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[var(--accent)] text-white flex items-center justify-center">
            <Check className="w-2.5 h-2.5 stroke-[3]" />
          </span>
        )}
      </div>
      <span
        className={`block text-[11px] font-semibold truncate ${
          selected ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
        }`}
      >
        {option.label}
      </span>
    </button>
  );
}

function AccentChip({
  option,
  selected,
  onSelect,
}: {
  option: { value: AccentId; label: string; dotClass: string };
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`h-10 px-3.5 text-xs font-medium rounded-[var(--radius-control)] border inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        selected
          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
      }`}
    >
      <span
        className={`w-4 h-4 rounded-full shrink-0 flex items-center justify-center ring-1 ring-black/10 ${option.dotClass}`}
      >
        {selected && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
      </span>
      {option.label}
    </button>
  );
}

export { DEFAULT_USER_SETTINGS };
