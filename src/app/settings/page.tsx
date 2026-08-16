'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import {
  Settings, Plus, Trash2, Wifi, ShieldCheck, Bell,
  Activity, Globe, Lock, ChevronRight, Radio,
  Network, Pencil, Check, X as IconX, Clock, TrendingUp,
  Cpu, WifiOff, Wifi as WifiIcon, ArrowDown as ArrowDownIcon,
  ExternalLink, Copy, CheckCircle2, AlertCircle,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

type Router = {
  id: string;
  ip: string;
  label: string;
  is_online?: number;
  latency_ms?: number;
  uptime_24h?: number;
  ping_interval_sec?: number;
};

type Tab = 'general' | 'router' | 'adguard' | 'alerts' | 'monitors';

type EditState = {
  label: string;
  ip: string;
  ping_interval_sec: string;
};

// ─── Small reusable components ────────────────────────────────────────────────

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-zinc-300">{label}</label>
      {children}
      {hint && <p className="text-[10.5px] text-zinc-600 leading-relaxed">{hint}</p>}
    </div>
  );
}

function SectionHeader({ icon: Icon, title, subtitle }: { icon: React.ElementType; title: string; subtitle: string }) {
  return (
    <div className="flex items-start gap-3 pb-4 mb-5 border-b border-white/[0.05]">
      <div className="p-2 rounded-lg bg-zinc-800/80">
        <Icon size={14} className="text-zinc-300" />
      </div>
      <div>
        <h3 className="text-sm font-semibold text-white leading-tight">{title}</h3>
        <p className="text-[11px] text-zinc-500 mt-0.5 leading-relaxed">{subtitle}</p>
      </div>
    </div>
  );
}

function TabBtn({
  active, onClick, icon: Icon, label, badge,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ElementType;
  label: string;
  badge?: number;
}) {
  return (
    <button
      onClick={onClick}
      className={`group flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-all cursor-pointer w-full text-left ${
        active
          ? 'bg-zinc-800 text-white shadow-sm ring-1 ring-white/[0.06]'
          : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/80'
      }`}
    >
      <Icon size={13} className={active ? 'text-zinc-200' : 'text-zinc-500 group-hover:text-zinc-400'} />
      <span className="flex-1">{label}</span>
      {badge != null && badge > 0 && (
        <span className="text-[9px] font-mono bg-zinc-700 text-zinc-300 rounded-full px-1.5 py-0.5 leading-none">
          {badge}
        </span>
      )}
      {active && <ChevronRight size={10} className="text-zinc-600 shrink-0" />}
    </button>
  );
}

function InfoBanner({ color, icon: Icon, children }: { color: 'amber' | 'blue' | 'emerald'; icon: React.ElementType; children: React.ReactNode }) {
  const styles = {
    amber: 'bg-amber-500/[0.06] border-amber-500/20 text-amber-400',
    blue:  'bg-blue-500/[0.06] border-blue-500/20 text-blue-400',
    emerald: 'bg-emerald-500/[0.06] border-emerald-500/20 text-emerald-400',
  };
  return (
    <div className={`flex items-start gap-2.5 p-3 rounded-lg border text-[10.5px] leading-relaxed ${styles[color]}`}>
      <Icon size={12} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

function StatusPill({ online }: { online: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 text-[9.5px] font-mono font-medium px-2 py-0.5 rounded-full ${
      online ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'
    }`}>
      <span className={`w-1 h-1 rounded-full ${online ? 'bg-emerald-400' : 'bg-red-400'}`} />
      {online ? 'Online' : 'Offline'}
    </span>
  );
}

const INTERVAL_PRESETS = [
  { label: '10s', value: '10' },
  { label: '30s', value: '30' },
  { label: '1m',  value: '60' },
  { label: '5m',  value: '300' },
];

// ─── Inline-editable RouterRow ────────────────────────────────────────────────

function RouterRow({
  router,
  onDelete,
  onSave,
}: {
  router: Router;
  onDelete: (id: string) => void;
  onSave: (id: string, data: EditState) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<EditState>({
    label: router.label,
    ip: router.ip,
    ping_interval_sec: String(router.ping_interval_sec ?? 30),
  });

  const handleSave = async () => {
    setSaving(true);
    await onSave(router.id, form);
    setSaving(false);
    setEditing(false);
  };

  const handleCancel = () => {
    setForm({ label: router.label, ip: router.ip, ping_interval_sec: String(router.ping_interval_sec ?? 30) });
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="rounded-xl border border-zinc-700/60 bg-zinc-900/60 p-3.5 space-y-3 animate-fade-in">
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="text-[10px] font-medium text-zinc-400">Label</label>
            <Input
              value={form.label}
              onChange={e => setForm(f => ({ ...f, label: e.target.value }))}
              className="h-7 text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-medium text-zinc-400">IP Address</label>
            <Input
              value={form.ip}
              onChange={e => setForm(f => ({ ...f, ip: e.target.value }))}
              className="h-7 text-xs font-mono"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-medium text-zinc-400">Ping Interval</label>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              value={form.ping_interval_sec}
              onChange={e => setForm(f => ({ ...f, ping_interval_sec: e.target.value }))}
              className="h-7 text-xs w-20"
            />
            <span className="text-[10px] text-zinc-600">seconds</span>
            <div className="flex gap-1 ml-1">
              {INTERVAL_PRESETS.map(p => (
                <button
                  key={p.value}
                  onClick={() => setForm(f => ({ ...f, ping_interval_sec: p.value }))}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
                    form.ping_interval_sec === p.value
                      ? 'bg-zinc-600 border-zinc-500 text-white'
                      : 'bg-zinc-800 border-white/[0.06] text-zinc-400 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            onClick={handleCancel}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <IconX size={11} /> Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-700 hover:bg-zinc-600 text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <Check size={11} /> {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex items-center gap-3 px-3.5 py-3 rounded-xl bg-zinc-900/40 border border-white/[0.04] hover:border-white/[0.08] hover:bg-zinc-900/70 transition-all">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-xs font-semibold text-white">{router.label}</span>
          <span className="text-[10px] text-zinc-500 font-mono">{router.ip}</span>
          <StatusPill online={router.is_online === 1} />
        </div>
        <div className="flex items-center gap-4 mt-1 flex-wrap">
          <span className="flex items-center gap-1 text-[10px] text-zinc-600">
            <Clock size={9} />
            <span>Every <span className="text-zinc-400">{router.ping_interval_sec ?? 30}s</span></span>
          </span>
          {router.is_online === 1 && router.latency_ms != null && router.latency_ms > 0 && (
            <span className="flex items-center gap-1 text-[10px] text-zinc-600">
              <Activity size={9} />
              <span className="text-emerald-400">{router.latency_ms.toFixed(1)} ms</span>
            </span>
          )}
          {router.uptime_24h != null && (
            <span className="flex items-center gap-1 text-[10px] text-zinc-600">
              <TrendingUp size={9} />
              <span className="text-zinc-400">{router.uptime_24h.toFixed(1)}% uptime</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
        <button
          onClick={() => setEditing(true)}
          className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
          title="Edit"
        >
          <Pencil size={12} />
        </button>
        <button
          onClick={() => onDelete(router.id)}
          className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-400/10 transition-colors cursor-pointer"
          title="Remove"
        >
          <Trash2 size={12} />
        </button>
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function SettingsPage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<Tab>('general');

  const [settings, setSettings] = useState({
    discord_webhook_url: '',
    speedtest_threshold_mbps: '',
    router_admin_user: '',
    router_admin_pass: '',
    adguard_username: '',
    adguard_password: '',
  });
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [adguardStatus, setAdguardStatus] = useState<any>(null);
  const [checkingAdguard, setCheckingAdguard] = useState(false);

  const [routers, setRouters] = useState<Router[]>([]);
  const [loadingRouters, setLoadingRouters] = useState(true);
  const [newRouter, setNewRouter] = useState({ ip: '', label: '', ping_interval_sec: '30' });
  const [addingRouter, setAddingRouter] = useState(false);

  const fetchAdguardStatus = async () => {
    setCheckingAdguard(true);
    try {
      const res = await fetch('/api/adguard/status');
      if (res.ok) {
        const data = await res.json();
        setAdguardStatus(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setCheckingAdguard(false);
    }
  };

  useEffect(() => {
    fetchSettings();
    fetchRouters();
    fetchAdguardStatus();
  }, []);


  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/settings');
      if (res.ok) {
        const data = await res.json();
        setSettings({
          discord_webhook_url: data.discord_webhook_url || '',
          speedtest_threshold_mbps: data.speedtest_threshold_mbps || '10',
          router_admin_user: data.router_admin_user || 'admin',
          router_admin_pass: data.router_admin_pass || 'admin',
          adguard_username: data.adguard_username || '',
          adguard_password: data.adguard_password || '',
        });
      }
    } catch (e) {
      console.error(e);
      toast('Failed to load settings', 'error');
    } finally {
      setLoadingSettings(false);
    }
  };

  const fetchRouters = useCallback(async () => {
    try {
      const res = await fetch('/api/routers');
      if (res.ok) {
        const data = await res.json();
        setRouters(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingRouters(false);
    }
  }, []);

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      if (res.ok) toast('Settings saved', 'success');
      else throw new Error();
    } catch {
      toast('Failed to save settings', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddRouter = async () => {
    if (!newRouter.ip || !newRouter.label) { toast('IP and label are required', 'error'); return; }
    setAddingRouter(true);
    try {
      const res = await fetch('/api/routers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ip: newRouter.ip,
          label: newRouter.label,
          ping_interval_sec: parseInt(newRouter.ping_interval_sec) || 30,
          admin_user: '', admin_pass: '',
        }),
      });
      if (res.ok) {
        toast('Monitor target added', 'success');
        setNewRouter({ ip: '', label: '', ping_interval_sec: '30' });
        fetchRouters();
      } else throw new Error();
    } catch {
      toast('Failed to add target', 'error');
    } finally {
      setAddingRouter(false);
    }
  };

  const handleDeleteRouter = async (id: string) => {
    if (!confirm('Remove this monitor target?')) return;
    try {
      const res = await fetch(`/api/routers/${id}`, { method: 'DELETE' });
      if (res.ok) { toast('Monitor removed', 'success'); fetchRouters(); }
      else throw new Error();
    } catch {
      toast('Failed to remove target', 'error');
    }
  };

  const handleSaveRouter = async (id: string, data: EditState) => {
    try {
      const res = await fetch(`/api/routers/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: data.label,
          ip: data.ip,
          ping_interval_sec: parseInt(data.ping_interval_sec) || 30,
        }),
      });
      if (res.ok) { toast('Monitor updated', 'success'); fetchRouters(); }
      else throw new Error();
    } catch {
      toast('Failed to update target', 'error');
    }
  };

  const isLan = (ip: string) =>
    ip.startsWith('192.168.') || ip.startsWith('10.') || !!ip.match(/^172\.(1[6-9]|2[0-9]|3[0-1])\./);

  const lanRouters = routers.filter(r => isLan(r.ip));
  const wanRouters = routers.filter(r => !isLan(r.ip));
  const onlineCount = routers.filter(r => r.is_online === 1).length;

  const TABS: { id: Tab; icon: React.ElementType; label: string; badge?: number }[] = [
    { id: 'general',  icon: Settings,    label: 'General' },
    { id: 'router',   icon: Wifi,        label: 'Router Credentials' },
    { id: 'adguard',  icon: ShieldCheck, label: 'AdGuard Home' },
    { id: 'alerts',   icon: Bell,        label: 'Alerts & Thresholds' },
    { id: 'monitors', icon: Radio,       label: 'Ping Monitors', badge: routers.length },
  ];

  const SaveBar = () => (
    <div className="flex justify-end pt-3 mt-2 border-t border-white/[0.04]">
      <Button onClick={handleSaveSettings} disabled={savingSettings}>
        {savingSettings ? 'Saving…' : 'Save Changes'}
      </Button>
    </div>
  );

  return (
    <div className="flex flex-col h-full gap-3 max-w-5xl mx-auto w-full">
      <div className="flex flex-col sm:flex-row gap-3 flex-1 min-h-0 overflow-hidden">

        {/* ── Tab Sidebar ─────────────────────────────────────────────────── */}
        <div className="sm:w-52 shrink-0 flex flex-row sm:flex-col gap-1 overflow-x-auto sm:overflow-visible pb-1 sm:pb-0 sm:pr-1">
          <div className="hidden sm:block text-[9px] font-bold text-zinc-600 uppercase tracking-widest px-2 mb-1 mt-0.5">
            Configuration
          </div>
          {TABS.map(t => (
            <TabBtn
              key={t.id}
              active={activeTab === t.id}
              onClick={() => setActiveTab(t.id)}
              icon={t.icon}
              label={t.label}
              badge={t.badge}
            />
          ))}
          <div className="hidden sm:flex items-center gap-1.5 mt-auto pt-4 px-2">
            <span className="text-[9px] text-zinc-600 font-mono">⌘7 to open</span>
          </div>
        </div>

        {/* ── Content ─────────────────────────────────────────────────────── */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">

          {/* GENERAL */}
          {activeTab === 'general' && (
            <Card className="p-5 flex flex-col gap-5">
              <SectionHeader icon={Settings} title="General" subtitle="Top-level application behaviour settings." />
              {loadingSettings ? <div className="text-xs text-zinc-500 py-4">Loading…</div> : (
                <>
                  <Field
                    label="Speed Test Alert Threshold (Mbps)"
                    hint="A Discord alert fires when your measured download speed drops below this value. Speed tests run every 2 hours."
                  >
                    <Input type="number" placeholder="10" value={settings.speedtest_threshold_mbps}
                      onChange={e => setSettings({ ...settings, speedtest_threshold_mbps: e.target.value })} />
                  </Field>
                  <SaveBar />
                </>
              )}
            </Card>
          )}

          {/* ROUTER CREDENTIALS */}
          {activeTab === 'router' && (
            <Card className="p-5 flex flex-col gap-5">
              <SectionHeader icon={Wifi} title="Router Credentials" subtitle="Admin credentials used to pull live QoS and device data from your Tenda router via its local API." />
              {loadingSettings ? <div className="text-xs text-zinc-500 py-4">Loading…</div> : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label="Admin Username" hint="Typically 'admin'">
                      <Input placeholder="admin" value={settings.router_admin_user}
                        onChange={e => setSettings({ ...settings, router_admin_user: e.target.value })} />
                    </Field>
                    <Field label="Admin Password" hint="Your router web panel password">
                      <Input type="password" placeholder="admin" value={settings.router_admin_pass}
                        onChange={e => setSettings({ ...settings, router_admin_pass: e.target.value })} />
                    </Field>
                  </div>
                  <InfoBanner color="amber" icon={Lock}>
                    Stored locally in ClickHouse. Used only for intranet API calls to 192.168.0.1 — never sent externally.
                  </InfoBanner>
                  <SaveBar />
                </>
              )}
            </Card>
          )}

          {/* ADGUARD */}
          {activeTab === 'adguard' && (
            <Card className="p-5 flex flex-col gap-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <SectionHeader
                  icon={ShieldCheck}
                  title="AdGuard Home Integration"
                  subtitle="Manage network-wide DNS filtering, ad blocking, and query telemetry."
                />
                {adguardStatus && (
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono border ${
                      adguardStatus.isOnline
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-red-500/10 text-red-400 border-red-500/20'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${adguardStatus.isOnline ? 'bg-emerald-500' : 'bg-red-500'}`} />
                      {adguardStatus.isOnline ? `AdGuard Online (${adguardStatus.version})` : 'AdGuard Offline'}
                    </span>
                    <a
                      href={adguardStatus.adguardUrl || 'http://localhost:31421'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-interactive inline-flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-medium border border-white/[0.08] transition-colors"
                    >
                      <span>Open AdGuard Panel</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                )}
              </div>

              {/* Router DNS Quick Setup Guide */}
              <div className="p-3.5 rounded-lg bg-zinc-900/80 border border-white/[0.08] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-200">How to point your router to Netsat DNS</span>
                  <span className="text-[10px] font-mono text-zinc-500">Port 53 (TCP/UDP)</span>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  To filter ads and track queries across your entire network, set your router’s Primary DHCP DNS to your Netsat host machine:
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono text-zinc-500">Primary DNS:</span>
                  <div className="flex items-center gap-1.5 bg-zinc-800/80 border border-white/[0.1] px-2.5 py-1 rounded font-mono text-xs text-emerald-400 font-semibold">
                    <span>{adguardStatus?.dnsHostIp || '192.168.0.112'}</span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(adguardStatus?.dnsHostIp || '192.168.0.112');
                        toast('Copied DNS IP to clipboard', 'success');
                      }}
                      className="p-0.5 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                      title="Copy IP"
                    >
                      <Copy size={12} />
                    </button>
                  </div>
                  <span className="text-[11px] text-zinc-500">→ Set this inside your router’s DHCP Server settings.</span>
                </div>
              </div>

              {loadingSettings ? <div className="text-xs text-zinc-500 py-4">Loading…</div> : (
                <>
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-zinc-300">API Sync Authentication</div>
                    <p className="text-[11px] text-zinc-500">
                      Credentials used by Netsat worker to sync DNS query logs into ClickHouse. (Default: <code className="text-zinc-400">admin</code> / <code className="text-zinc-400">admin1089</code>)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                      <Field label="Username">
                        <Input placeholder="admin" value={settings.adguard_username}
                          onChange={e => setSettings({ ...settings, adguard_username: e.target.value })} />
                      </Field>
                      <Field label="Password">
                        <Input type="password" placeholder="admin1089" value={settings.adguard_password}
                          onChange={e => setSettings({ ...settings, adguard_password: e.target.value })} />
                      </Field>
                    </div>
                  </div>

                  <SaveBar />
                </>
              )}
            </Card>
          )}

          {/* ALERTS */}
          {activeTab === 'alerts' && (
            <Card className="p-5 flex flex-col gap-5">
              <SectionHeader icon={Bell} title="Alerts & Notifications" subtitle="Configure your Discord webhook and which events trigger real-time alerts." />
              {loadingSettings ? <div className="text-xs text-zinc-500 py-4">Loading…</div> : (
                <>
                  <Field label="Discord Webhook URL" hint="Create a webhook in Discord → Server Settings → Integrations → Webhooks.">
                    <Input placeholder="https://discord.com/api/webhooks/…" value={settings.discord_webhook_url}
                      onChange={e => setSettings({ ...settings, discord_webhook_url: e.target.value })} />
                  </Field>
                  <Field label="Speed Alert Threshold (Mbps)" hint="Alert fires when download speed drops below this value.">
                    <Input type="number" placeholder="10" value={settings.speedtest_threshold_mbps}
                      onChange={e => setSettings({ ...settings, speedtest_threshold_mbps: e.target.value })} />
                  </Field>

                  <div>
                    <p className="text-[10.5px] font-semibold text-zinc-400 uppercase tracking-wider mb-2">Active Triggers</p>
                    <div className="rounded-xl border border-white/[0.05] bg-zinc-900/40 overflow-hidden divide-y divide-white/[0.04]">
                      {([
                        { icon: Cpu,          color: 'text-sky-400',     bg: 'bg-sky-400/10',     label: 'New device joined the network',   desc: 'Fires when a device is seen for the first time' },
                        { icon: WifiOff,      color: 'text-red-400',     bg: 'bg-red-400/10',     label: 'Monitor target went offline',      desc: 'ICMP ping stopped responding' },
                        { icon: WifiIcon,     color: 'text-emerald-400', bg: 'bg-emerald-400/10', label: 'Monitor target came back online',  desc: 'ICMP ping resumed after outage' },
                        { icon: ArrowDownIcon,color: 'text-amber-400',   bg: 'bg-amber-400/10',   label: 'Download speed below threshold',   desc: 'Speed test result dropped below your limit' },
                      ] as const).map(item => (
                        <div key={item.label} className="flex items-center gap-3.5 px-4 py-3">
                          <div className={`p-1.5 rounded-lg ${item.bg} shrink-0`}>
                            <item.icon size={12} className={item.color} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs text-zinc-200">{item.label}</p>
                            <p className="text-[10px] text-zinc-600 mt-0.5">{item.desc}</p>
                          </div>
                          <span className="text-[9.5px] font-mono text-emerald-400 bg-emerald-400/10 px-2.5 py-1 rounded-full shrink-0">
                            Active
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <SaveBar />
                </>
              )}
            </Card>
          )}

          {/* MONITORS */}
          {activeTab === 'monitors' && (
            <div className="flex flex-col gap-3">

              {/* Stats bar */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'LAN Targets', value: lanRouters.length, icon: Wifi, color: 'text-sky-400' },
                  { label: 'WAN Targets', value: wanRouters.length, icon: Globe, color: 'text-violet-400' },
                  { label: 'Online Now',  value: onlineCount,       icon: Activity, color: 'text-emerald-400' },
                ].map(m => (
                  <div key={m.label} className="surface-card p-3.5 flex items-center gap-3">
                    <div className={`p-1.5 rounded-lg bg-zinc-800 ${m.color}`}>
                      <m.icon size={13} />
                    </div>
                    <div>
                      <div className="text-lg font-bold text-white leading-none">{m.value}</div>
                      <div className="text-[10px] text-zinc-500 mt-0.5">{m.label}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* LAN */}
              <Card className="p-4 flex flex-col gap-3">
                <SectionHeader icon={Wifi} title="Local Backbone Targets" subtitle="Private-range IPs (192.168.x.x, 10.x.x.x) — routers, APs, switches." />
                {loadingRouters ? (
                  <div className="text-xs text-zinc-500 py-2">Loading…</div>
                ) : lanRouters.length === 0 ? (
                  <div className="text-xs text-zinc-500 py-5 border border-dashed border-white/[0.07] rounded-xl text-center">
                    No LAN targets configured yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {lanRouters.map(r => (
                      <RouterRow key={r.id} router={r} onDelete={handleDeleteRouter} onSave={handleSaveRouter} />
                    ))}
                  </div>
                )}
              </Card>

              {/* WAN */}
              <Card className="p-4 flex flex-col gap-3">
                <SectionHeader icon={Globe} title="Internet / WAN Targets" subtitle="Public IPs like 8.8.8.8 or 1.1.1.1 to monitor external connectivity." />
                {loadingRouters ? (
                  <div className="text-xs text-zinc-500 py-2">Loading…</div>
                ) : wanRouters.length === 0 ? (
                  <div className="text-xs text-zinc-500 py-5 border border-dashed border-white/[0.07] rounded-xl text-center">
                    No WAN targets configured yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {wanRouters.map(r => (
                      <RouterRow key={r.id} router={r} onDelete={handleDeleteRouter} onSave={handleSaveRouter} />
                    ))}
                  </div>
                )}
              </Card>

              {/* Add new */}
              <Card className="p-4 flex flex-col gap-4">
                <SectionHeader icon={Plus} title="Add Monitor Target" subtitle="Any IP address will be continuously pinged by the background worker." />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Label" hint="e.g. 'Google DNS', 'AP - Floor 2'">
                    <Input placeholder="e.g. Google DNS" value={newRouter.label}
                      onChange={e => setNewRouter({ ...newRouter, label: e.target.value })} />
                  </Field>
                  <Field label="IP Address" hint="Any reachable IPv4 address">
                    <Input placeholder="e.g. 8.8.8.8 or 192.168.0.3" value={newRouter.ip}
                      onChange={e => setNewRouter({ ...newRouter, ip: e.target.value })} />
                  </Field>
                </div>

                <Field label="Ping Interval" hint="How often to send an ICMP ping. Shorter intervals give more data but more DB writes.">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Input type="number" placeholder="30" value={newRouter.ping_interval_sec}
                      onChange={e => setNewRouter({ ...newRouter, ping_interval_sec: e.target.value })}
                      className="w-24" />
                    <span className="text-[10px] text-zinc-600">seconds</span>
                    <div className="flex gap-1.5">
                      {INTERVAL_PRESETS.map(p => (
                        <button key={p.value} onClick={() => setNewRouter({ ...newRouter, ping_interval_sec: p.value })}
                          className={`px-2.5 py-1.5 rounded-lg text-[10px] font-mono border cursor-pointer transition-colors ${
                            newRouter.ping_interval_sec === p.value
                              ? 'bg-zinc-700 border-zinc-600 text-white'
                              : 'bg-zinc-900 border-white/[0.07] text-zinc-400 hover:text-white hover:border-white/[0.15]'
                          }`}>
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </Field>

                <div className="flex justify-end">
                  <Button onClick={handleAddRouter} disabled={addingRouter} className="flex items-center gap-2">
                    <Plus size={13} />
                    {addingRouter ? 'Adding…' : 'Add Monitor Target'}
                  </Button>
                </div>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
