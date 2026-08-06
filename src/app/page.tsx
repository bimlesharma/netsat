'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Activity, Wifi, WifiOff } from 'lucide-react';
import { format } from 'date-fns';

type Router = {
  id: string;
  ip: string;
  label: string;
  is_online: number;
  latency_ms: number;
  last_seen: string;
};

export default function Dashboard() {
  const [routers, setRouters] = useState<Router[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchRouters = async () => {
      try {
        const res = await fetch('/api/routers');
        if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
        const data = await res.json();
        if (Array.isArray(data)) {
          setRouters(data);
        }
      } catch (err) {
        console.error('Failed to fetch routers', err);
      } finally {
        setLoading(false);
      }
    };
    
    fetchRouters();
    const interval = setInterval(fetchRouters, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-50 p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-8">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white">Network Monitor</h1>
            <p className="text-neutral-400 mt-1">Live status of your home network devices</p>
          </div>
          <Activity className="w-8 h-8 text-blue-500" />
        </header>

        {loading ? (
          <div className="text-neutral-400 animate-pulse">Loading status...</div>
        ) : routers.length === 0 ? (
          <div className="text-neutral-400 p-6 rounded-lg bg-neutral-900 border border-neutral-800">
            No router data available or unable to connect to database service.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {routers.map(router => {
              const isOnline = router.is_online === 1;
              
              return (
                <Card key={router.id} className="bg-neutral-900 border-neutral-800 text-neutral-200">
                  <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm font-medium">
                      {router.label}
                    </CardTitle>
                    {isOnline ? (
                      <Wifi className="w-4 h-4 text-green-500" />
                    ) : (
                      <WifiOff className="w-4 h-4 text-red-500" />
                    )}
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold mb-2">
                      {isOnline ? (
                        <span className="text-green-500 drop-shadow-[0_0_8px_rgba(34,197,94,0.4)]">Online</span>
                      ) : (
                        <span className="text-red-500 drop-shadow-[0_0_8px_rgba(239,68,68,0.4)]">Offline</span>
                      )}
                    </div>
                    
                    <div className="flex flex-col space-y-1 text-xs text-neutral-400">
                      <div className="flex justify-between">
                        <span>IP Address</span>
                        <span className="font-mono text-neutral-300">{router.ip}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Latency</span>
                        <span className="text-neutral-300">{isOnline ? `${router.latency_ms} ms` : '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Last Seen</span>
                        <span className="text-neutral-300">
                          {router.last_seen 
                            ? format(new Date(router.last_seen), 'HH:mm:ss') 
                            : 'Never'}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
