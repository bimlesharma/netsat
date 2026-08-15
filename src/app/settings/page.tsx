'use client';

import React, { useEffect, useState } from 'react';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { Settings, Server, Plus, Trash2 } from 'lucide-react';

type Router = {
  id: string;
  ip: string;
  label: string;
};

export default function SettingsPage() {
  const { toast } = useToast();
  
  // Settings State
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

  // Routers State
  const [routers, setRouters] = useState<Router[]>([]);
  const [loadingRouters, setLoadingRouters] = useState(true);
  const [newRouter, setNewRouter] = useState({ ip: '', label: '', admin_user: '', admin_pass: '' });
  const [addingRouter, setAddingRouter] = useState(false);

  useEffect(() => {
    fetchSettings();
    fetchRouters();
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

  const fetchRouters = async () => {
    try {
      const res = await fetch('/api/routers');
      if (res.ok) {
        const data = await res.json();
        setRouters(data);
      }
    } catch (e) {
      console.error(e);
      toast('Failed to load routers', 'error');
    } finally {
      setLoadingRouters(false);
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      
      if (res.ok) {
        toast('Settings saved successfully', 'success');
      } else {
        throw new Error('Failed to save settings');
      }
    } catch (e) {
      console.error(e);
      toast('Failed to save settings', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddRouter = async () => {
    if (!newRouter.ip || !newRouter.label) {
      toast('Please provide both IP and label', 'error');
      return;
    }
    setAddingRouter(true);
    try {
      const res = await fetch('/api/routers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newRouter),
      });
      if (res.ok) {
        toast('Router added', 'success');
        setNewRouter({ ip: '', label: '', admin_user: '', admin_pass: '' });
        fetchRouters();
      } else {
        throw new Error('Failed to add router');
      }
    } catch (e) {
      console.error(e);
      toast('Failed to add router', 'error');
    } finally {
      setAddingRouter(false);
    }
  };

  const handleDeleteRouter = async (id: string) => {
    if (!confirm('Are you sure you want to remove this router?')) return;
    
    try {
      const res = await fetch(`/api/routers/${id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        toast('Router removed', 'success');
        fetchRouters();
      } else {
        throw new Error('Failed to remove router');
      }
    } catch (e) {
      console.error(e);
      toast('Failed to remove router', 'error');
    }
  };

  return (
    <div className="flex flex-col h-full gap-4 max-w-4xl mx-auto w-full">
      <PageHeader
        title="Settings"
        subtitle="Manage application configuration and monitored routers"
        icon={Settings}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Global Settings */}
        <div className="space-y-4">
          <Card className="p-4 flex flex-col gap-4">
            <div>
              <h3 className="text-sm font-semibold text-white mb-1">Global Settings</h3>
              <p className="text-xs text-zinc-400">Configure global application variables.</p>
            </div>
            
            {loadingSettings ? (
              <div className="text-sm text-zinc-500 py-4">Loading settings...</div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">Discord Webhook URL</label>
                  <Input 
                    placeholder="https://discord.com/api/webhooks/..." 
                    value={settings.discord_webhook_url}
                    onChange={(e) => setSettings({ ...settings, discord_webhook_url: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">Speedtest Alert Threshold (Mbps)</label>
                  <Input 
                    type="number" 
                    placeholder="10" 
                    value={settings.speedtest_threshold_mbps}
                    onChange={(e) => setSettings({ ...settings, speedtest_threshold_mbps: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">Default Router Admin Username</label>
                  <Input 
                    placeholder="admin" 
                    value={settings.router_admin_user}
                    onChange={(e) => setSettings({ ...settings, router_admin_user: e.target.value })}
                  />
                </div>
                
                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">Default Router Admin Password</label>
                  <Input 
                    type="password" 
                    placeholder="admin" 
                    value={settings.router_admin_pass}
                    onChange={(e) => setSettings({ ...settings, router_admin_pass: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">AdGuard Home Username</label>
                  <Input 
                    placeholder="admin" 
                    value={settings.adguard_username}
                    onChange={(e) => setSettings({ ...settings, adguard_username: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-zinc-300">AdGuard Home Password</label>
                  <Input 
                    type="password" 
                    placeholder="admin" 
                    value={settings.adguard_password}
                    onChange={(e) => setSettings({ ...settings, adguard_password: e.target.value })}
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <Button onClick={handleSaveSettings} disabled={savingSettings}>
                    {savingSettings ? 'Saving...' : 'Save Settings'}
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* Routers Management */}
        <div className="space-y-4">
          <Card className="p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-white mb-1">Monitored Routers</h3>
                <p className="text-xs text-zinc-400">Manage routers and access points in your network.</p>
              </div>
              <Server className="text-zinc-500" size={18} />
            </div>

            <div className="flex flex-col gap-2">
              {loadingRouters ? (
                <div className="text-sm text-zinc-500 py-2">Loading routers...</div>
              ) : routers.length === 0 ? (
                <div className="text-sm text-zinc-500 py-2 border border-dashed border-white/[0.1] rounded-md text-center">
                  No routers added yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {routers.map((router) => (
                    <div key={router.id} className="flex items-center justify-between p-2 rounded-md bg-zinc-900/50 border border-white/[0.05]">
                      <div className="flex flex-col">
                        <span className="text-sm font-medium text-white">{router.label}</span>
                        <span className="text-xs text-zinc-500 font-mono">{router.ip}</span>
                      </div>
                      <button 
                        onClick={() => handleDeleteRouter(router.id)}
                        className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-400/10 rounded-md transition-colors"
                        title="Remove Router"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-white/[0.05] pt-4 mt-2">
              <h4 className="text-xs font-semibold text-zinc-300 mb-3">Add New Router</h4>
              <div className="flex flex-col gap-3">
                <Input 
                  placeholder="Router Label (e.g., Main AP)" 
                  value={newRouter.label}
                  onChange={(e) => setNewRouter({ ...newRouter, label: e.target.value })}
                />
                <Input 
                  placeholder="IP Address (e.g., 192.168.0.1)" 
                  value={newRouter.ip}
                  onChange={(e) => setNewRouter({ ...newRouter, ip: e.target.value })}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Input 
                    placeholder="Admin Username (Optional)" 
                    value={newRouter.admin_user}
                    onChange={(e) => setNewRouter({ ...newRouter, admin_user: e.target.value })}
                  />
                  <Input 
                    type="password"
                    placeholder="Admin Password (Optional)" 
                    value={newRouter.admin_pass}
                    onChange={(e) => setNewRouter({ ...newRouter, admin_pass: e.target.value })}
                  />
                </div>
                <Button onClick={handleAddRouter} disabled={addingRouter} className="w-full flex items-center justify-center gap-2">
                  <Plus size={14} /> {addingRouter ? 'Adding...' : 'Add Router'}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
