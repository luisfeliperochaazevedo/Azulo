import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  EyeOff,
  Film,
  Flag,
  Pin,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { formatCompactCount, formatRelativeTimePt, resolveMediaUrl } from '../lib/utils';
import {
  assignUserRole,
  deleteVideoPermanently,
  listAllVideosAdmin,
  listBanAppeals,
  listModerationLogs,
  listProfiles,
  listReports,
  listRoleRecords,
  markLogReverted,
  moderateUserAccount,
  resolveReport,
  reviewBanAppeal,
  savePlatformConfig,
  seedInitialShowcaseVideos,
  updateVideoAdmin,
} from '../lib/db';
import type {
  BanAppealItem,
  ModerationLogItem,
  PlatformConfig,
  Profile,
  ReportItem,
  RoleRecord,
  UserRole,
  VideoPost,
} from '../types/app';

interface ModerationAdminViewProps {
  currentUser: Profile | null;
  role: UserRole;
  platformConfig: PlatformConfig;
  onConfigUpdated: (next: PlatformConfig) => void;
  onFeedChanged: () => void;
  onToast: (text: string, type?: 'info' | 'success' | 'error') => void;
}

type AdminTab = 'denuncias' | 'contas' | 'conteudo' | 'revisoes' | 'regras' | 'registros';

export function ModerationAdminView({
  currentUser,
  role,
  platformConfig,
  onConfigUpdated,
  onFeedChanged,
  onToast,
}: ModerationAdminViewProps) {
  const [tab, setTab] = useState<AdminTab>('denuncias');
  const [loading, setLoading] = useState(false);

  const [reports, setReports] = useState<ReportItem[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [appeals, setAppeals] = useState<BanAppealItem[]>([]);
  const [logs, setLogs] = useState<ModerationLogItem[]>([]);
  const [roleRecords, setRoleRecords] = useState<RoleRecord[]>([]);

  const [draftConfig, setDraftConfig] = useState<PlatformConfig>(platformConfig);
  const [hashtagsInput, setHashtagsInput] = useState(platformConfig.featuredHashtags.join(', '));
  const [savingConfig, setSavingConfig] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [reportFilter, setReportFilter] = useState<'all' | 'pending' | 'actioned' | 'dismissed'>('pending');

  const isAdmin = role === 'admin';
  const isMod = role === 'moderator' || isAdmin;

  useEffect(() => {
    setDraftConfig(platformConfig);
    setHashtagsInput(platformConfig.featuredHashtags.join(', '));
  }, [platformConfig]);

  async function refreshAll() {
    if (!currentUser || !isMod) return;
    setLoading(true);
    try {
      const [rep, prof, vid, apl, lg] = await Promise.all([
        listReports(),
        listProfiles(100),
        listAllVideosAdmin(100),
        listBanAppeals(true),
        listModerationLogs(100),
      ]);
      setReports(rep);
      setProfiles(prof);
      setVideos(vid);
      setAppeals(apl);
      setLogs(lg);
      if (isAdmin) {
        const roles = await listRoleRecords();
        setRoleRecords(roles);
      }
    } catch {
      onToast('Erro ao carregar dados de moderação.', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshAll();
  }, [currentUser?.uid, role]);

  if (!currentUser || !isMod) {
    return (
      <div className="max-w-md mx-auto px-5 py-20 text-center space-y-3">
        <Shield className="w-10 h-10 mx-auto text-rose-400" />
        <h1 className="text-xl font-bold">Acesso restrito</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Este painel é exclusivo para moderadores e administradores autorizados.
        </p>
      </div>
    );
  }

  const roleMap = new Map(roleRecords.map((r) => [r.uid, r.role]));
  const pendingReports = reports.filter((r) => r.status === 'pending').length;
  const pendingAppeals = appeals.filter((a) => a.status === 'pending').length;

  const visibleReports = reports.filter((r) =>
    reportFilter === 'all' ? true : r.status === reportFilter
  );

  const visibleProfiles = profiles.filter((p) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.displayName.toLowerCase().includes(q) ||
      p.handle.toLowerCase().includes(q) ||
      p.uid.toLowerCase().includes(q)
    );
  });

  async function handleResolveReport(
    report: ReportItem,
    status: 'actioned' | 'dismissed',
    applyStrike: boolean
  ) {
    if (!currentUser) return;
    try {
      if (status === 'actioned' && report.targetType === 'video') {
        await updateVideoAdmin(
          currentUser,
          report.targetId,
          report.targetLabel || report.targetId,
          { visibility: 'removed' },
          `Denúncia procedente: ${report.reason}`
        );
      }
      const res = await resolveReport(
        currentUser,
        report,
        status,
        status === 'actioned' ? `Procedente (${report.reason})` : 'Sem violação confirmada',
        applyStrike,
        draftConfig
      );
      onToast(
        res.autoAction || (status === 'actioned' ? 'Denúncia aplicada.' : 'Denúncia arquivada.'),
        'success'
      );
      refreshAll();
      onFeedChanged();
    } catch {
      onToast('Não foi possível processar a denúncia.', 'error');
    }
  }

  async function handleUserAction(
    target: Profile,
    action: 'activate' | 'suspend' | 'ban' | 'strike' | 'clear_strikes'
  ) {
    if (!currentUser) return;
    const reason =
      action === 'ban'
        ? 'Banimento manual pela moderação'
        : action === 'suspend'
        ? `Suspensão manual (${draftConfig.suspendDurationHours}h)`
        : action === 'activate'
        ? 'Conta reativada pela moderação'
        : action === 'strike'
        ? 'Advertência registrada pela moderação'
        : 'Advertências zeradas pela moderação';
    try {
      await moderateUserAccount(
        currentUser,
        target,
        action,
        reason,
        draftConfig.suspendDurationHours
      );
      onToast(`Ação "${reason}" concluída em @${target.handle}.`, 'success');
      refreshAll();
    } catch {
      onToast('Não foi possível alterar esta conta.', 'error');
    }
  }

  async function handleRoleChange(target: Profile, nextRole: 'user' | 'moderator' | 'admin') {
    if (!currentUser || !isAdmin) return;
    try {
      await assignUserRole(currentUser, target, nextRole);
      onToast(`Papel de @${target.handle} atualizado para ${nextRole}.`, 'success');
      refreshAll();
    } catch {
      onToast('Não foi possível alterar a permissão.', 'error');
    }
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser || !isAdmin) return;
    setSavingConfig(true);
    try {
      const next: PlatformConfig = {
        ...draftConfig,
        featuredHashtags: hashtagsInput
          .split(',')
          .map((t) => t.trim().replace(/^#/, '').toLowerCase())
          .filter(Boolean)
          .slice(0, 12),
      };
      await savePlatformConfig(currentUser, next);
      onConfigUpdated(next);
      onToast('Configurações e regras automáticas salvas remotamente.', 'success');
      refreshAll();
    } catch {
      onToast('Erro ao salvar configurações.', 'error');
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleSeedVideos() {
    if (!currentUser || !isAdmin) return;
    setSeeding(true);
    try {
      const count = await seedInitialShowcaseVideos(currentUser, draftConfig);
      onConfigUpdated({ ...draftConfig, seeded: true });
      onToast(`${count} vídeos iniciais publicados no feed.`, 'success');
      refreshAll();
      onFeedChanged();
    } catch {
      onToast('Erro ao publicar vídeos iniciais.', 'error');
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-12 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
            <Shield className="w-6 h-6 text-[var(--accent)]" />
            Moderação e administração
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {platformConfig.primaryModeratorName} · @{platformConfig.primaryModeratorHandle} ·{' '}
            {isAdmin ? 'Administrador' : 'Moderador'}
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={refreshAll}
          className="h-10 px-4 text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] rounded-[var(--radius-control)] inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Atualizar dados
        </button>
      </header>

      {/* Summary strip (unboxed single-row tabular metrics) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <SummaryMetric label="Denúncias pendentes" value={pendingReports} />
        <SummaryMetric label="Revisões abertas" value={pendingAppeals} />
        <SummaryMetric label="Vídeos cadastrados" value={videos.length} />
        <SummaryMetric label="Contas registradas" value={profiles.length} />
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 border-b border-[var(--border-subtle)]">
        {(
          [
            { id: 'denuncias', label: 'Denúncias', icon: Flag },
            { id: 'contas', label: 'Contas e papéis', icon: Users },
            { id: 'conteudo', label: 'Conteúdo', icon: Film },
            { id: 'revisoes', label: 'Revisões', icon: RotateCcw },
            { id: 'regras', label: 'Regras e config', icon: SlidersHorizontal },
            { id: 'registros', label: 'Registros', icon: ClipboardList },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`h-11 px-3.5 text-sm font-medium border-b-2 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tab === t.id
                  ? 'border-[var(--accent)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Denúncias */}
      {tab === 'denuncias' && (
        <section className="space-y-4">
          <div className="inline-flex items-center gap-1 p-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--radius-control)]">
            {(['pending', 'actioned', 'dismissed', 'all'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setReportFilter(f)}
                className={`px-3 h-8 text-xs font-medium rounded-[calc(var(--radius-control)-3px)] cursor-pointer ${
                  reportFilter === f
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {f === 'pending'
                  ? 'Pendentes'
                  : f === 'actioned'
                  ? 'Aplicadas'
                  : f === 'dismissed'
                  ? 'Arquivadas'
                  : 'Todas'}
              </button>
            ))}
          </div>

          <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {visibleReports.length === 0 ? (
              <p className="py-12 text-center text-sm text-[var(--text-muted)]">
                Nenhuma denúncia neste filtro.
              </p>
            ) : (
              visibleReports.map((r) => (
                <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="text-sm font-semibold">{r.reason}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Alvo: {r.targetType} · {r.targetLabel || r.targetId} · Gravidade:{' '}
                      <span
                        className={
                          r.severity === 'critical'
                            ? 'text-rose-400 font-semibold'
                            : r.severity === 'high'
                            ? 'text-amber-400 font-semibold'
                            : 'text-[var(--text-secondary)]'
                        }
                      >
                        {r.severity}
                      </span>{' '}
                      · {formatRelativeTimePt(r.createdAt)}
                    </p>
                    {r.details && (
                      <p className="text-xs text-[var(--text-secondary)]">{r.details}</p>
                    )}
                    <p className="text-xs text-[var(--text-muted)]">
                      Enviada por @{r.reporterHandle || 'usuario'} · Status: {r.status}
                    </p>
                  </div>
                  {r.status === 'pending' && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleResolveReport(r, 'actioned', true)}
                        className="h-9 px-3.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-[var(--radius-control)] cursor-pointer"
                      >
                        Aplicar e punir
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveReport(r, 'dismissed', false)}
                        className="h-9 px-3.5 text-xs font-medium bg-[var(--bg-elevated)] hover:opacity-90 rounded-[var(--radius-control)] cursor-pointer"
                      >
                        Arquivar
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Tab 2: Contas e Papéis */}
      {tab === 'contas' && (
        <section className="space-y-4">
          <input
            type="search"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            placeholder="Filtrar conta por nome, @handle ou UID..."
            className="w-full max-w-md h-11 px-3.5 text-sm bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] focus:outline-none focus:border-[var(--accent)]"
          />
          <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {visibleProfiles.map((p) => {
              const assignedRole = roleMap.get(p.uid);
              return (
                <div key={p.uid} className="p-4 flex flex-col lg:flex-row lg:items-center gap-4">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <Avatar src={p.photoUrl} name={p.displayName} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {p.displayName}{' '}
                        <span className="text-xs font-normal text-[var(--text-muted)]">
                          @{p.handle}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--text-muted)] tabular-nums">
                        Status: {p.status} · Advertências: {p.strikeCount} ·{' '}
                        {formatCompactCount(p.followersCount)} seguidores
                        {assignedRole ? ` · Papel: ${assignedRole}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleUserAction(p, 'strike')}
                      className="h-8 px-2.5 text-xs bg-[var(--bg-elevated)] hover:opacity-90 rounded-[var(--radius-control)] cursor-pointer"
                    >
                      +1 Advertência
                    </button>
                    {p.status !== 'suspended' && (
                      <button
                        type="button"
                        onClick={() => handleUserAction(p, 'suspend')}
                        className="h-8 px-2.5 text-xs bg-amber-600/15 text-amber-700 dark:text-amber-300 hover:bg-amber-600/25 rounded-[var(--radius-control)] font-medium cursor-pointer"
                      >
                        Suspender
                      </button>
                    )}
                    {p.status !== 'banned' ? (
                      <button
                        type="button"
                        onClick={() => handleUserAction(p, 'ban')}
                        className="h-8 px-2.5 text-xs bg-rose-600/15 text-rose-700 dark:text-rose-300 hover:bg-rose-600/25 rounded-[var(--radius-control)] font-medium cursor-pointer"
                      >
                        Banir
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleUserAction(p, 'activate')}
                        className="h-8 px-2.5 text-xs bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-85 rounded-[var(--radius-control)] font-medium cursor-pointer"
                      >
                        Reativar
                      </button>
                    )}
                    {isAdmin && p.uid !== currentUser.uid && (
                      <select
                        aria-label={`Permissão de ${p.handle}`}
                        value={assignedRole || 'user'}
                        onChange={(e) =>
                          handleRoleChange(p, e.target.value as 'user' | 'moderator' | 'admin')
                        }
                        className="h-8 px-2 text-xs bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] cursor-pointer"
                      >
                        <option value="user">Usuário</option>
                        <option value="moderator">Moderador</option>
                        <option value="admin">Admin</option>
                      </select>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Tab 3: Conteúdo Remoto */}
      {tab === 'conteudo' && (
        <section className="space-y-4">
          {isAdmin && (
            <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-[var(--border-subtle)]">
              <div>
                <p className="text-sm font-semibold">Vídeos iniciais de destaque</p>
                <p className="text-xs text-[var(--text-muted)]">
                  Adiciona 5 vídeos verticais com identidade azul ao feed real no banco de dados.
                </p>
              </div>
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeedVideos}
                className="h-10 px-4 text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 rounded-[var(--radius-control)] inline-flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                {seeding ? 'Publicando...' : 'Publicar 5 vídeos iniciais'}
              </button>
            </div>
          )}

          <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {videos.length === 0 ? (
              <p className="py-12 text-center text-sm text-[var(--text-muted)]">
                Nenhum vídeo cadastrado ainda.
              </p>
            ) : (
              videos.map((v) => (
                <div key={v.id} className="p-3.5 flex items-center gap-3.5">
                  <img
                    src={resolveMediaUrl(v.posterUrl)}
                    alt={v.caption}
                    referrerPolicy="no-referrer"
                    className="w-11 h-16 rounded-[var(--radius-control)] object-cover shrink-0 bg-[var(--bg-canvas)]"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium line-clamp-1">{v.caption}</p>
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">
                      @{v.authorHandle} · {v.visibility} · {v.reportCount} denúncias ·{' '}
                      {formatCompactCount(v.likesCount)} curtidas
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      title={v.isPinned ? 'Desafixar' : 'Fixar no topo'}
                      onClick={async () => {
                        await updateVideoAdmin(
                          currentUser,
                          v.id,
                          v.caption,
                          { isPinned: !v.isPinned },
                          v.isPinned ? 'Desafixado' : 'Fixado no topo'
                        );
                        refreshAll();
                        onFeedChanged();
                      }}
                      className={`w-9 h-9 rounded-[var(--radius-control)] flex items-center justify-center cursor-pointer ${
                        v.isPinned
                          ? 'bg-[var(--accent)] text-white'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <Pin className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      title={v.isFeatured ? 'Remover destaque' : 'Destacar'}
                      onClick={async () => {
                        await updateVideoAdmin(
                          currentUser,
                          v.id,
                          v.caption,
                          { isFeatured: !v.isFeatured },
                          v.isFeatured ? 'Destaque removido' : 'Destacado'
                        );
                        refreshAll();
                        onFeedChanged();
                      }}
                      className={`w-9 h-9 rounded-[var(--radius-control)] flex items-center justify-center cursor-pointer ${
                        v.isFeatured
                          ? 'bg-[var(--accent)] text-white'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <Star className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      title={v.visibility === 'removed' ? 'Restaurar' : 'Ocultar / Remover'}
                      onClick={async () => {
                        await updateVideoAdmin(
                          currentUser,
                          v.id,
                          v.caption,
                          { visibility: v.visibility === 'removed' ? 'public' : 'removed' },
                          v.visibility === 'removed' ? 'Restaurado' : 'Removido pela administração'
                        );
                        refreshAll();
                        onFeedChanged();
                      }}
                      className="w-9 h-9 rounded-[var(--radius-control)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-amber-600 dark:hover:text-amber-300 flex items-center justify-center cursor-pointer"
                    >
                      <EyeOff className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      title="Excluir definitivamente"
                      onClick={async () => {
                        await deleteVideoPermanently(v.id, v.authorId, currentUser);
                        onToast('Vídeo excluído definitivamente.', 'info');
                        refreshAll();
                        onFeedChanged();
                      }}
                      className="w-9 h-9 rounded-[var(--radius-control)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-rose-400 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Tab 4: Revisões / Apelos */}
      {tab === 'revisoes' && (
        <section className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          {appeals.length === 0 ? (
            <p className="py-12 text-center text-sm text-[var(--text-muted)]">
              Nenhum pedido de revisão de banimento registrado.
            </p>
          ) : (
            appeals.map((a) => (
              <div key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex-1 min-w-0 space-y-1">
                  <p className="text-sm font-semibold">@{a.userHandle}</p>
                  <p className="text-sm text-[var(--text-secondary)]">{a.reason}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Status: {a.status} · {formatRelativeTimePt(a.createdAt)}
                  </p>
                </div>
                {a.status === 'pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await reviewBanAppeal(currentUser, a, 'approved', 'Conta reavaliada e liberada');
                        onToast('Revisão aprovada e conta reativada.', 'success');
                        refreshAll();
                      }}
                      className="h-9 px-3.5 text-xs font-semibold text-white bg-[var(--accent)] rounded-[var(--radius-control)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Aprovar
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await reviewBanAppeal(currentUser, a, 'rejected', 'Decisão mantida pela equipe');
                        onToast('Revisão recusada.', 'info');
                        refreshAll();
                      }}
                      className="h-9 px-3.5 text-xs font-medium bg-[var(--bg-elevated)] rounded-[var(--radius-control)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Recusar
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </section>
      )}

      {/* Tab 5: Regras Automáticas & Config Remota */}
      {tab === 'regras' && (
        <form
          onSubmit={handleSaveConfig}
          className="space-y-6"
        >
          <div className="space-y-4">
            <h2 className="text-base font-bold">Identificação configurável da moderação principal</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Defina o nome e @handle exibidos nos comunicados oficiais de moderação. As permissões reais são sempre verificadas com segurança no servidor.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs text-[var(--text-secondary)]">Nome do moderador principal</span>
                <input
                  value={draftConfig.primaryModeratorName}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, primaryModeratorName: e.target.value })
                  }
                  disabled={!isAdmin}
                  maxLength={80}
                  className="w-full h-11 px-3.5 text-sm bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] disabled:opacity-60"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-[var(--text-secondary)]">@Handle configurável</span>
                <input
                  value={draftConfig.primaryModeratorHandle}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, primaryModeratorHandle: e.target.value })
                  }
                  disabled={!isAdmin}
                  maxLength={40}
                  className="w-full h-11 px-3.5 text-sm bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] disabled:opacity-60"
                />
              </label>
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-[var(--border-subtle)]">
            <h2 className="text-base font-bold">Regras de banimento automático</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex items-center justify-between p-3 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] cursor-pointer">
                <span className="text-sm">Ativar auto-banimento</span>
                <input
                  type="checkbox"
                  checked={draftConfig.autoBanEnabled}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, autoBanEnabled: e.target.checked })
                  }
                />
              </label>
              <label className="flex items-center justify-between p-3 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] cursor-pointer">
                <span className="text-sm">Banir em denúncia grave</span>
                <input
                  type="checkbox"
                  checked={draftConfig.autoBanOnCriticalReports}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setDraftConfig({
                      ...draftConfig,
                      autoBanOnCriticalReports: e.target.checked,
                    })
                  }
                />
              </label>
              <NumberInput
                label="Advertências para suspensão"
                value={draftConfig.maxStrikesBeforeSuspend}
                disabled={!isAdmin}
                min={1}
                max={20}
                onChange={(v) => setDraftConfig({ ...draftConfig, maxStrikesBeforeSuspend: v })}
              />
              <NumberInput
                label="Advertências para banimento"
                value={draftConfig.maxStrikesBeforeBan}
                disabled={!isAdmin}
                min={1}
                max={50}
                onChange={(v) => setDraftConfig({ ...draftConfig, maxStrikesBeforeBan: v })}
              />
              <NumberInput
                label="Duração da suspensão (horas)"
                value={draftConfig.suspendDurationHours}
                disabled={!isAdmin}
                min={1}
                max={8760}
                onChange={(v) => setDraftConfig({ ...draftConfig, suspendDurationHours: v })}
              />
              <NumberInput
                label="Limite de denúncias graves"
                value={draftConfig.criticalReportThreshold}
                disabled={!isAdmin}
                min={1}
                max={50}
                onChange={(v) => setDraftConfig({ ...draftConfig, criticalReportThreshold: v })}
              />
            </div>
          </div>

          <div className="space-y-4 pt-4 border-t border-[var(--border-subtle)]">
            <h2 className="text-base font-bold">Controle remoto da plataforma</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex items-center justify-between p-3 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] cursor-pointer">
                <span className="text-sm">Permitir envios</span>
                <input
                  type="checkbox"
                  checked={draftConfig.allowUploads}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, allowUploads: e.target.checked })
                  }
                />
              </label>
              <label className="flex items-center justify-between p-3 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] cursor-pointer">
                <span className="text-sm">Comentários ativos</span>
                <input
                  type="checkbox"
                  checked={draftConfig.allowCommentsGlobal}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, allowCommentsGlobal: e.target.checked })
                  }
                />
              </label>
              <label className="flex items-center justify-between p-3 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] cursor-pointer">
                <span className="text-sm">Modo manutenção</span>
                <input
                  type="checkbox"
                  checked={draftConfig.maintenanceMode}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, maintenanceMode: e.target.checked })
                  }
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs text-[var(--text-secondary)]">
                Aviso global no topo (opcional)
              </span>
              <input
                value={draftConfig.announcementText}
                disabled={!isAdmin}
                maxLength={240}
                onChange={(e) =>
                  setDraftConfig({ ...draftConfig, announcementText: e.target.value })
                }
                placeholder="Ex.: Nova atualização de recursos disponível hoje!"
                className="w-full h-11 px-3.5 text-sm bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] disabled:opacity-60"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[var(--text-secondary)]">
                Hashtags em destaque (separadas por vírgula)
              </span>
              <input
                value={hashtagsInput}
                disabled={!isAdmin}
                onChange={(e) => setHashtagsInput(e.target.value)}
                className="w-full h-11 px-3.5 text-sm bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] disabled:opacity-60"
              />
            </label>
          </div>

          {isAdmin && (
            <button
              type="submit"
              disabled={savingConfig}
              className="h-11 px-6 text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 rounded-[var(--radius-control)] inline-flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingConfig ? 'Salvando...' : 'Salvar configurações remotas'}
            </button>
          )}
        </form>
      )}

      {/* Tab 6: Registros de Auditoria */}
      {tab === 'registros' && (
        <section className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          {logs.length === 0 ? (
            <p className="py-12 text-center text-sm text-[var(--text-muted)]">
              Nenhuma ação de moderação registrada ainda.
            </p>
          ) : (
            logs.map((lg) => (
              <div key={lg.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1 min-w-0 space-y-0.5">
                  <p className="text-sm font-semibold">
                    {lg.action}{' '}
                    {lg.automated && (
                      <span className="text-xs font-normal text-amber-400">· Automático</span>
                    )}
                    {lg.reverted && (
                      <span className="text-xs font-normal text-[var(--accent)]">· Revertido</span>
                    )}
                  </p>
                  <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                    @{lg.actorHandle} · {lg.targetType}: {lg.targetLabel || lg.targetId} ·{' '}
                    {formatRelativeTimePt(lg.createdAt)}
                  </p>
                  {lg.reason && (
                    <p className="text-xs text-[var(--text-secondary)]">{lg.reason}</p>
                  )}
                </div>
                {!lg.reverted && (lg.targetType === 'user' || lg.targetType === 'video') && (
                  <button
                    type="button"
                    onClick={async () => {
                      await markLogReverted(currentUser, lg);
                      onToast('Ação revertida.', 'success');
                      refreshAll();
                      onFeedChanged();
                    }}
                    className="h-8 px-3 text-xs font-medium bg-[var(--bg-elevated)] hover:opacity-90 rounded-[var(--radius-control)] shrink-0 cursor-pointer"
                  >
                    Reverter
                  </button>
                )}
              </div>
            ))
          )}
        </section>
      )}
    </div>
  );
}

function SummaryMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="py-3 border-b border-[var(--border-subtle)]">
      <p className="text-xs text-[var(--text-muted)]">{label}</p>
      <p className="text-2xl font-bold tabular-nums mt-1">{value}</p>
    </div>
  );
}

function NumberInput({
  label,
  value,
  min,
  max,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  onChange: (n: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs text-[var(--text-secondary)]">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(Number(e.target.value) || min)}
        className="w-full h-11 px-3.5 text-sm bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-[var(--radius-control)] tabular-nums disabled:opacity-60"
      />
    </label>
  );
}
