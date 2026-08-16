'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Wifi, ChevronRight, ChevronLeft, Check, Plus, Trash2,
  Bell, ShieldCheck, Globe, Zap, Activity, ArrowRight, Loader2,
  Radio, Info, Lock, User, Eye, EyeOff, Clock, Gauge,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

type RouterEntry = { ip: string; label: string; ping_interval_sec: number };

type FormState = {
  // Step: admin
  admin_username: string;
  admin_password: string;
  admin_password_confirm: string;
  // Step: network
  subnet: string;
  // Step: routers
  routers: RouterEntry[];
  // Step: integrations
  router_admin_user: string;
  router_admin_pass: string;
  discord_webhook_url: string;
  speedtest_threshold_mbps: string;
  adguard_username: string;
  adguard_password: string;
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

const isValidIp = (ip: string) =>
  /^(\d{1,3}\.){3}\d{1,3}$/.test(ip) &&
  ip.split('.').every((n) => parseInt(n) >= 0 && parseInt(n) <= 255);

const isValidSubnet = (s: string) =>
  /^(\d{1,3}\.){2}\d{1,3}$/.test(s) &&
  s.split('.').every((n) => parseInt(n) >= 0 && parseInt(n) <= 255);

function guessSubnet(ip: string): string {
  const parts = ip.split('.');
  if (parts.length >= 3) return parts.slice(0, 3).join('.');
  return ip;
}

const PING_PRESETS = [
  { label: '10s', value: 10 },
  { label: '30s', value: 30 },
  { label: '1m',  value: 60 },
  { label: '5m',  value: 300 },
];

// ─── Small UI components ──────────────────────────────────────────────────────

function StepIndicator({ current, total }: { current: number; total: number }) {
  return (
    <div className="flex items-center gap-2">
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className={`h-1 rounded-full transition-all duration-500 ${
            i < current
              ? 'bg-emerald-500 w-6'
              : i === current
              ? 'bg-white w-8'
              : 'bg-zinc-700 w-4'
          }`}
        />
      ))}
    </div>
  );
}

function Field({
  label,
  hint,
  children,
  optional,
}: {
  label: string;
  hint?: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <label className="text-xs font-medium text-zinc-300">{label}</label>
        {optional && (
          <span className="text-[9.5px] text-zinc-600 font-mono bg-zinc-800 px-1.5 py-0.5 rounded">
            optional
          </span>
        )}
      </div>
      {children}
      {hint && (
        <p className="text-[10.5px] text-zinc-600 leading-relaxed">{hint}</p>
      )}
    </div>
  );
}

function TextInput({
  value,
  onChange,
  placeholder,
  type = 'text',
  className = '',
  autoFocus,
  onKeyDown,
  prefix,
  suffix,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  className?: string;
  autoFocus?: boolean;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  id?: string;
}) {
  return (
    <div className="relative">
      {prefix && (
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-600 pointer-events-none">
          {prefix}
        </span>
      )}
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onKeyDown={onKeyDown}
        className={`w-full bg-zinc-900 border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/20 focus:ring-1 focus:ring-white/10 transition-colors font-mono ${prefix ? 'pl-8' : ''} ${suffix ? 'pr-9' : ''} ${className}`}
      />
      {suffix && (
        <span className="absolute right-2.5 top-1/2 -translate-y-1/2">
          {suffix}
        </span>
      )}
    </div>
  );
}

function InfoNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 p-3 rounded-lg bg-blue-500/[0.06] border border-blue-500/15 text-[10.5px] text-blue-400 leading-relaxed">
      <Info size={11} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

function WarnNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-500/[0.06] border border-amber-500/15 text-[10.5px] text-amber-400 leading-relaxed">
      <Lock size={11} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

function IntegrationCard({
  icon: Icon,
  title,
  desc,
  children,
}: {
  icon: React.ElementType;
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <div className="p-4 rounded-xl bg-zinc-900/60 border border-white/[0.06] space-y-3">
      <div className="flex items-center gap-2.5">
        <div className="w-6 h-6 rounded-lg bg-zinc-800 flex items-center justify-center shrink-0">
          <Icon size={11} className="text-zinc-300" />
        </div>
        <div>
          <div className="text-xs font-semibold text-white">{title}</div>
          <div className="text-[10px] text-zinc-500">{desc}</div>
        </div>
      </div>
      {children}
    </div>
  );
}

// ─── Steps ────────────────────────────────────────────────────────────────────

function StepWelcome({ onNext }: { onNext: () => void }) {
  return (
    <div className="flex flex-col items-center text-center gap-8 py-4">
      <div className="relative">
        <div className="w-20 h-20 rounded-2xl bg-zinc-800/80 border border-white/[0.08] flex items-center justify-center shadow-2xl">
          <Activity size={32} className="text-white" />
        </div>
        <div className="absolute -top-1 -right-1 w-5 h-5 bg-emerald-500 rounded-full flex items-center justify-center shadow-lg">
          <Zap size={10} className="text-black" />
        </div>
      </div>

      <div className="space-y-3 max-w-sm">
        <h1 className="text-2xl font-bold text-white tracking-tight">
          Welcome to Netsat
        </h1>
        <p className="text-sm text-zinc-400 leading-relaxed">
          Your self-hosted home network monitoring dashboard. Let&apos;s get you set up in under a minute.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 w-full max-w-xs text-left">
        {[
          { icon: Radio,       label: 'Ping monitor',    desc: 'Real-time uptime tracking' },
          { icon: Wifi,        label: 'Device discovery', desc: 'ARP scan your LAN' },
          { icon: Activity,    label: 'Speed tests',      desc: 'Ookla-powered, scheduled' },
          { icon: ShieldCheck, label: 'DNS traffic',      desc: 'AdGuard Home sync' },
        ].map(({ icon: Icon, label, desc }) => (
          <div
            key={label}
            className="flex items-start gap-2.5 p-3 rounded-xl bg-zinc-900/60 border border-white/[0.04]"
          >
            <div className="w-6 h-6 rounded-lg bg-zinc-800 flex items-center justify-center shrink-0 mt-0.5">
              <Icon size={11} className="text-zinc-300" />
            </div>
            <div>
              <div className="text-[11px] font-semibold text-white">{label}</div>
              <div className="text-[10px] text-zinc-600 mt-0.5">{desc}</div>
            </div>
          </div>
        ))}
      </div>

      <button
        onClick={onNext}
        className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-white text-black text-sm font-semibold hover:bg-zinc-100 transition-colors cursor-pointer shadow-lg"
      >
        Get started <ArrowRight size={14} />
      </button>
    </div>
  );
}

function StepAdminPassword({
  form, setForm, onNext, onBack,
}: {
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  onNext: () => void;
  onBack: () => void;
}) {
  const [errors, setErrors] = useState<{ username?: string; password?: string; confirm?: string }>({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const validate = () => {
    const e: typeof errors = {};
    if (!form.admin_username.trim()) e.username = 'Username is required';
    else if (form.admin_username.trim().length < 3) e.username = 'Must be at least 3 characters';
    if (!form.admin_password) e.password = 'Password is required';
    else if (form.admin_password.length < 8) e.password = 'Must be at least 8 characters';
    if (form.admin_password !== form.admin_password_confirm) e.confirm = 'Passwords do not match';
    return e;
  };

  const handleNext = () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length === 0) onNext();
  };

  const strength = (() => {
    const p = form.admin_password;
    if (!p) return 0;
    let s = 0;
    if (p.length >= 8) s++;
    if (p.length >= 12) s++;
    if (/[A-Z]/.test(p)) s++;
    if (/[0-9]/.test(p)) s++;
    if (/[^A-Za-z0-9]/.test(p)) s++;
    return s;
  })();

  const strengthLabel = ['', 'Weak', 'Fair', 'Good', 'Strong', 'Very strong'][strength] || '';
  const strengthColor  = ['', 'bg-red-500', 'bg-orange-400', 'bg-yellow-400', 'bg-emerald-400', 'bg-emerald-500'][strength] || '';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white mb-1">Secure Your Instance</h2>
        <p className="text-[12px] text-zinc-500 leading-relaxed">
          Create an admin account to protect access to your Netsat dashboard.
        </p>
      </div>

      <div className="space-y-4">
        <Field label="Admin Username" hint="This is the username you'll use to log in.">
          <TextInput
            id="setup-admin-username"
            value={form.admin_username}
            onChange={(v) => { setForm((f) => ({ ...f, admin_username: v })); setErrors((e) => ({ ...e, username: undefined })); }}
            placeholder="admin"
            autoFocus
            prefix={<User size={13} />}
          />
          {errors.username && <p className="text-[10.5px] text-red-400 mt-1">{errors.username}</p>}
        </Field>

        <Field label="Password" hint="Minimum 8 characters. Use a mix of letters, numbers, and symbols.">
          <TextInput
            id="setup-admin-password"
            type={showPassword ? 'text' : 'password'}
            value={form.admin_password}
            onChange={(v) => { setForm((f) => ({ ...f, admin_password: v })); setErrors((e) => ({ ...e, password: undefined })); }}
            placeholder="••••••••"
            prefix={<Lock size={13} />}
            suffix={
              <button type="button" onClick={() => setShowPassword((x) => !x)}
                className="text-zinc-600 hover:text-zinc-400 transition-colors cursor-pointer p-0.5" tabIndex={-1}>
                {showPassword ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            }
          />
          {form.admin_password && (
            <div className="space-y-1 mt-1.5">
              <div className="flex gap-1">
                {[1,2,3,4,5].map((i) => (
                  <div key={i} className={`h-0.5 flex-1 rounded-full transition-all duration-300 ${i <= strength ? strengthColor : 'bg-zinc-800'}`} />
                ))}
              </div>
              <p className={`text-[10px] ${strength <= 1 ? 'text-red-400' : strength <= 2 ? 'text-orange-400' : strength <= 3 ? 'text-yellow-400' : 'text-emerald-400'}`}>
                {strengthLabel}
              </p>
            </div>
          )}
          {errors.password && <p className="text-[10.5px] text-red-400 mt-1">{errors.password}</p>}
        </Field>

        <Field label="Confirm Password">
          <TextInput
            id="setup-admin-confirm"
            type={showConfirm ? 'text' : 'password'}
            value={form.admin_password_confirm}
            onChange={(v) => { setForm((f) => ({ ...f, admin_password_confirm: v })); setErrors((e) => ({ ...e, confirm: undefined })); }}
            placeholder="••••••••"
            prefix={<Lock size={13} />}
            suffix={
              <button type="button" onClick={() => setShowConfirm((x) => !x)}
                className="text-zinc-600 hover:text-zinc-400 transition-colors cursor-pointer p-0.5" tabIndex={-1}>
                {showConfirm ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            }
          />
          {errors.confirm && <p className="text-[10.5px] text-red-400 mt-1">{errors.confirm}</p>}
        </Field>
      </div>

      <InfoNote>
        Credentials are stored as a salted hash — never in plain text. You can change your password later in Settings.
      </InfoNote>

      <div className="flex justify-between pt-2">
        <button onClick={onBack} className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer">
          <ChevronLeft size={13} /> Back
        </button>
        <button onClick={handleNext} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-100 transition-colors cursor-pointer">
          Continue <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
}

function StepNetwork({
  form, setForm, onNext, onBack,
}: {
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  onNext: () => void;
  onBack: () => void;
}) {
  const [subnetError, setSubnetError] = useState('');

  const handleNext = () => {
    if (!isValidSubnet(form.subnet)) {
      setSubnetError('Enter a valid subnet prefix like 192.168.1 or 10.0.0');
      return;
    }
    setSubnetError('');
    onNext();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white mb-1">Network Configuration</h2>
        <p className="text-[12px] text-zinc-500 leading-relaxed">
          Tell netsat about your home network so it can discover devices and scan the right subnet.
        </p>
      </div>

      <Field
        label="Subnet Prefix"
        hint="The first 3 octets of your LAN. Devices matching this prefix will be discovered."
      >
        <TextInput
          value={form.subnet}
          onChange={(v) => { setForm((f) => ({ ...f, subnet: v })); if (subnetError) setSubnetError(''); }}
          placeholder="192.168.1"
          autoFocus
        />
        {subnetError && <p className="text-[10.5px] text-red-400 mt-1">{subnetError}</p>}
      </Field>

      <div className="grid grid-cols-3 gap-2">
        {['192.168.0', '192.168.1', '10.0.0'].map((preset) => (
          <button
            key={preset}
            onClick={() => setForm((f) => ({ ...f, subnet: preset }))}
            className={`px-3 py-2 rounded-lg text-[11px] font-mono border transition-colors cursor-pointer ${
              form.subnet === preset
                ? 'bg-zinc-700 border-zinc-500 text-white'
                : 'bg-zinc-900 border-white/[0.06] text-zinc-500 hover:text-white hover:border-white/[0.12]'
            }`}
          >
            {preset}.x
          </button>
        ))}
      </div>

      <InfoNote>
        Not sure? Check your router&apos;s DHCP settings or your device&apos;s IP address — the first 3 octets are the subnet prefix (e.g.{' '}
        <span className="font-mono">192.168.1.5</span> → subnet is <span className="font-mono">192.168.1</span>).
      </InfoNote>

      <div className="flex justify-between pt-2">
        <button onClick={onBack} className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer">
          <ChevronLeft size={13} /> Back
        </button>
        <button onClick={handleNext} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-100 transition-colors cursor-pointer">
          Continue <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
}

function StepRouters({
  form, setForm, onNext, onBack,
}: {
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  onNext: () => void;
  onBack: () => void;
}) {
  const [newIp, setNewIp] = useState(`${form.subnet}.1`);
  const [newLabel, setNewLabel] = useState('');
  const [newInterval, setNewInterval] = useState(30);
  const [error, setError] = useState('');

  const addRouter = () => {
    if (!isValidIp(newIp)) { setError('Enter a valid IP address like 192.168.1.1'); return; }
    if (!newLabel.trim()) { setError('Label is required'); return; }
    if (form.routers.some((r) => r.ip === newIp)) { setError('This IP is already in the list'); return; }
    setError('');
    setForm((f) => ({ ...f, routers: [...f.routers, { ip: newIp, label: newLabel.trim(), ping_interval_sec: newInterval }] }));
    setNewIp(`${form.subnet}.`);
    setNewLabel('');
    setNewInterval(30);
  };

  const removeRouter = (ip: string) =>
    setForm((f) => ({ ...f, routers: f.routers.filter((r) => r.ip !== ip) }));

  const handleKeyDown = (e: React.KeyboardEvent) => { if (e.key === 'Enter') addRouter(); };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-white mb-1">Add Monitor Targets</h2>
        <p className="text-[12px] text-zinc-500 leading-relaxed">
          Add routers and access points to monitor. Netsat will ping them continuously to track uptime.
        </p>
      </div>

      {form.routers.length > 0 && (
        <div className="space-y-2">
          {form.routers.map((r) => (
            <div key={r.ip} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-zinc-900/60 border border-white/[0.06]">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <div className="flex-1 min-w-0">
                <span className="text-xs font-semibold text-white">{r.label}</span>
                <span className="text-[10px] text-zinc-500 font-mono ml-2">{r.ip}</span>
                <span className="text-[10px] text-zinc-700 ml-2">every {r.ping_interval_sec}s</span>
              </div>
              <button onClick={() => removeRouter(r.ip)} className="p-1 rounded-lg text-zinc-600 hover:text-red-400 hover:bg-red-400/10 transition-colors cursor-pointer">
                <Trash2 size={11} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3 p-3.5 rounded-xl bg-zinc-900/40 border border-white/[0.05]">
        {/* IP + Label row */}
        <div className="grid grid-cols-5 gap-2">
          <div className="col-span-2">
            <label className="text-[10px] text-zinc-500 mb-1 block">IP Address</label>
            <TextInput value={newIp} onChange={setNewIp} placeholder={`${form.subnet}.1`} onKeyDown={handleKeyDown} />
          </div>
          <div className="col-span-3">
            <label className="text-[10px] text-zinc-500 mb-1 block">Label</label>
            <TextInput value={newLabel} onChange={setNewLabel} placeholder="Main Router" onKeyDown={handleKeyDown} />
          </div>
        </div>

        {/* Ping interval row */}
        <div>
          <label className="text-[10px] text-zinc-500 mb-1.5 flex items-center gap-1">
            <Clock size={9} /> Ping Interval
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={newInterval}
              onChange={(e) => setNewInterval(Math.max(1, parseInt(e.target.value) || 30))}
              className="w-16 bg-zinc-900 border border-white/[0.08] rounded-lg px-2 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-white/20 focus:ring-1 focus:ring-white/10 transition-colors"
            />
            <span className="text-[10px] text-zinc-600">seconds</span>
            <div className="flex gap-1 ml-1">
              {PING_PRESETS.map((p) => (
                <button
                  key={p.value}
                  onClick={() => setNewInterval(p.value)}
                  className={`px-2 py-1 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
                    newInterval === p.value
                      ? 'bg-zinc-600 border-zinc-500 text-white'
                      : 'bg-zinc-800 border-white/[0.06] text-zinc-500 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && <p className="text-[10.5px] text-red-400">{error}</p>}

        <button onClick={addRouter} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-white hover:bg-zinc-800 border border-white/[0.06] hover:border-white/[0.12] transition-colors cursor-pointer">
          <Plus size={11} /> Add target
        </button>
      </div>

      <InfoNote>
        Add your gateway router first (usually <span className="font-mono">{form.subnet}.1</span>), then any access points or switches. You can add more later in Settings → Ping Monitors.
      </InfoNote>

      <div className="flex justify-between pt-2">
        <button onClick={onBack} className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer">
          <ChevronLeft size={13} /> Back
        </button>
        <button
          onClick={onNext}
          disabled={form.routers.length === 0}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-100 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Continue <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
}

function StepIntegrations({
  form, setForm, onSubmit, onBack, submitting,
}: {
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  onSubmit: () => void;
  onBack: () => void;
  submitting: boolean;
}) {
  const [showRouterPass, setShowRouterPass] = useState(false);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-white mb-1">Integrations & Credentials</h2>
        <p className="text-[12px] text-zinc-500 leading-relaxed">
          All optional — configure now or skip and do it later in Settings.
        </p>
      </div>

      <div className="space-y-3">
        {/* Router Admin Credentials */}
        <IntegrationCard icon={Wifi} title="Router Admin Credentials" desc="Used to pull live QoS and traffic data from your Tenda router's local API">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Username" optional>
              <TextInput
                value={form.router_admin_user}
                onChange={(v) => setForm((f) => ({ ...f, router_admin_user: v }))}
                placeholder="admin"
                prefix={<User size={13} />}
              />
            </Field>
            <Field label="Password" optional>
              <TextInput
                type={showRouterPass ? 'text' : 'password'}
                value={form.router_admin_pass}
                onChange={(v) => setForm((f) => ({ ...f, router_admin_pass: v }))}
                placeholder="••••••••"
                prefix={<Lock size={13} />}
                suffix={
                  <button type="button" onClick={() => setShowRouterPass((x) => !x)}
                    className="text-zinc-600 hover:text-zinc-400 transition-colors cursor-pointer p-0.5" tabIndex={-1}>
                    {showRouterPass ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                }
              />
            </Field>
          </div>
          <WarnNote>
            These are your router web panel credentials (e.g. admin / admin). Used only for local intranet API calls — never sent externally.
          </WarnNote>
        </IntegrationCard>

        {/* Speed Test Threshold */}
        <IntegrationCard icon={Gauge} title="Speed Test Threshold" desc="Trigger a Discord alert when download speed drops below this value">
          <Field label="Minimum Download Speed (Mbps)" optional hint="Speed tests run every 2 hours via Ookla Speedtest CLI.">
            <TextInput
              type="number"
              value={form.speedtest_threshold_mbps}
              onChange={(v) => setForm((f) => ({ ...f, speedtest_threshold_mbps: v }))}
              placeholder="10"
            />
          </Field>
        </IntegrationCard>

        {/* Discord Alerts */}
        <IntegrationCard icon={Bell} title="Discord Alerts" desc="Notified when routers go down, come back up, or speed drops">
          <Field label="Webhook URL" optional>
            <TextInput
              value={form.discord_webhook_url}
              onChange={(v) => setForm((f) => ({ ...f, discord_webhook_url: v }))}
              placeholder="https://discord.com/api/webhooks/..."
            />
          </Field>
        </IntegrationCard>

        {/* AdGuard Home */}
        <IntegrationCard icon={ShieldCheck} title="AdGuard Home DNS" desc="Pre-configured bundled DNS ad-blocker & query analytics (Web UI on port 31421, default credentials: admin / admin1089)">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Username" optional hint="Leave blank to use default 'admin'">
              <TextInput value={form.adguard_username} onChange={(v) => setForm((f) => ({ ...f, adguard_username: v }))} placeholder="admin" />
            </Field>
            <Field label="Password" optional hint="Leave blank to use default 'admin1089'">
              <TextInput type="password" value={form.adguard_password} onChange={(v) => setForm((f) => ({ ...f, adguard_password: v }))} placeholder="admin1089" />
            </Field>
          </div>
        </IntegrationCard>

      </div>

      <div className="flex justify-between pt-1">
        <button onClick={onBack} disabled={submitting} className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-50">
          <ChevronLeft size={13} /> Back
        </button>
        <button
          onClick={onSubmit}
          disabled={submitting}
          className="flex items-center gap-2 px-5 py-2 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-100 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed min-w-[120px] justify-center"
        >
          {submitting ? (
            <><Loader2 size={12} className="animate-spin" /> Setting up…</>
          ) : (
            <><Check size={12} /> Finish setup</>
          )}
        </button>
      </div>
    </div>
  );
}

// ─── Main wizard ──────────────────────────────────────────────────────────────

type Step = 'welcome' | 'admin' | 'network' | 'routers' | 'integrations';
const TOTAL_INDICATOR_STEPS = 4; // admin, network, routers, integrations

export default function SetupPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('welcome');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState<FormState>({
    admin_username: 'admin',
    admin_password: '',
    admin_password_confirm: '',
    subnet: '192.168.0',
    routers: [],
    router_admin_user: 'admin',
    router_admin_pass: '',
    discord_webhook_url: '',
    speedtest_threshold_mbps: '10',
    adguard_username: '',
    adguard_password: '',
  });

  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    fetch('/api/setup')
      .then(res => res.json())
      .then(data => {
        if (!data.needsSetup) router.replace('/');
        else setIsChecking(false);
      })
      .catch(() => setIsChecking(false));
  }, [router]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const h = window.location.hostname;
      const isPrivate =
        h.startsWith('192.168.') ||
        h.startsWith('10.') ||
        /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(h);
      if (isPrivate) setForm((f) => ({ ...f, subnet: guessSubnet(h) }));
    }
  }, []);

  if (isChecking) {
    return <div className="min-h-screen bg-[#09090b] flex items-center justify-center"><Loader2 className="animate-spin text-zinc-500" /></div>;
  }

  const indicatorStep =
    step === 'welcome'      ? 0
    : step === 'admin'      ? 1
    : step === 'network'    ? 2
    : step === 'routers'    ? 3
    : 4;

  const handleSubmit = async () => {
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          admin_username: form.admin_username.trim(),
          admin_password: form.admin_password,
          subnet: form.subnet,
          routers: form.routers,
          router_admin_user: form.router_admin_user || undefined,
          router_admin_pass: form.router_admin_pass || undefined,
          discord_webhook_url: form.discord_webhook_url || undefined,
          speedtest_threshold_mbps: form.speedtest_threshold_mbps || undefined,
          adguard_username: form.adguard_username || undefined,
          adguard_password: form.adguard_password || undefined,
        }),
      });
      if (!res.ok) {
        const data = await res.json() as { error?: string };
        throw new Error(data.error || 'Setup failed');
      }
      // Auto-login after setup completes
      await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: form.admin_username.trim(),
          password: form.admin_password,
        }),
      });
      router.push('/');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#09090b] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-2 mb-8 justify-center relative">
          <div className="w-7 h-7 rounded-lg bg-zinc-800 border border-white/[0.08] flex items-center justify-center">
            <Globe size={14} className="text-zinc-300" />
          </div>
          <span className="text-sm font-semibold text-zinc-300 tracking-tight">netsat</span>
          {step !== 'welcome' && (
            <div className="absolute right-0">
              <StepIndicator current={indicatorStep} total={TOTAL_INDICATOR_STEPS} />
            </div>
          )}
        </div>

        <div className="bg-zinc-900/50 border border-white/[0.07] rounded-2xl p-6 shadow-2xl backdrop-blur-sm">
          {step === 'welcome'      && <StepWelcome onNext={() => setStep('admin')} />}
          {step === 'admin'        && <StepAdminPassword form={form} setForm={setForm} onNext={() => setStep('network')} onBack={() => setStep('welcome')} />}
          {step === 'network'      && <StepNetwork form={form} setForm={setForm} onNext={() => setStep('routers')} onBack={() => setStep('admin')} />}
          {step === 'routers'      && <StepRouters form={form} setForm={setForm} onNext={() => setStep('integrations')} onBack={() => setStep('network')} />}
          {step === 'integrations' && <StepIntegrations form={form} setForm={setForm} onSubmit={handleSubmit} onBack={() => setStep('routers')} submitting={submitting} />}

          {error && (
            <div className="mt-4 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-[11px] text-red-400">
              {error}
            </div>
          )}
        </div>

        <p className="text-center text-[10px] text-zinc-700 mt-6">
          All data stays on your device — netsat is 100% self-hosted
        </p>
      </div>
    </div>
  );
}
