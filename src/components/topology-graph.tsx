'use client';

import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import {
  Globe,
  Router as RouterIcon,
  Wifi,
  Smartphone,
  Laptop,
  Tv,
  Cpu,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RefreshCw,
  Layers,
  Sparkles,
} from 'lucide-react';
import { isRecentlyActive, formatDistanceIST } from '@/lib/time';

export type RouterData = {
  id: string;
  ip: string;
  label: string;
  is_online: number;
  latency_ms: number;
  last_seen: string;
  uptime_24h: number | null;
};

export type DeviceData = {
  mac: string;
  ip: string;
  hostname: string;
  vendor: string;
  label: string; // Connected AP label if scraped
  first_seen: string;
  last_seen: string;
};

export type TopologyNode = {
  id: string;
  type: 'gateway' | 'main_router' | 'ap' | 'device';
  label: string;
  ip: string;
  mac?: string;
  vendor?: string;
  hostname?: string;
  isOnline: boolean;
  latencyMs?: number;
  uptime24h?: number | null;
  lastSeen?: string;
  parentId?: string;
  parentIp?: string;
  parentLabel?: string;
  x: number;
  y: number;
};

export type TopologyLink = {
  sourceId: string;
  targetId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  active: boolean;
};

type Props = {
  routers: RouterData[];
  devices: DeviceData[];
  selectedNodeId: string | null;
  onSelectNode: (node: TopologyNode | null) => void;
  layoutMode: 'tree' | 'radial';
  filterQuery?: string;
  activeOnly?: boolean;
  currentDeviceIp?: string | null;
};

// Device icon selector based on vendor / hostname
function getDeviceIcon(vendor: string, hostname: string) {
  const text = `${vendor} ${hostname}`.toLowerCase();
  if (text.includes('tv') || text.includes('roku') || text.includes('firestick') || text.includes('chromecast')) return Tv;
  if (text.includes('phone') || text.includes('android') || text.includes('iphone') || text.includes('galaxy') || text.includes('pixel')) return Smartphone;
  if (text.includes('macbook') || text.includes('laptop') || text.includes('desktop') || text.includes('pc') || text.includes('thinkpad')) return Laptop;
  if (text.includes('espressif') || text.includes('esp') || text.includes('tuya') || text.includes('arduino') || text.includes('iot')) return Cpu;
  return Wifi;
}

export function TopologyGraph({
  routers,
  devices,
  selectedNodeId,
  onSelectNode,
  layoutMode,
  filterQuery = '',
  activeOnly = false,
  currentDeviceIp = null,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  // Identify main router vs slave APs
  const mainRouter = useMemo(() => routers.find(r => r.ip === '192.168.0.1') ?? routers[0], [routers]);
  const apRouters = useMemo(() => routers.filter(r => r.id !== mainRouter?.id), [routers, mainRouter]);

  // Filtered devices
  const filteredDevices = useMemo(() => {
    const q = filterQuery.toLowerCase().trim();
    return devices.filter(d => {
      // Exclude router IPs from client device nodes to avoid duplicate nodes
      if (routers.some(r => r.ip === d.ip)) return false;
      if (activeOnly && !isRecentlyActive(d.last_seen)) return false;
      if (!q) return true;
      return (
        d.ip.includes(q) ||
        d.mac.toLowerCase().includes(q) ||
        d.hostname.toLowerCase().includes(q) ||
        d.vendor.toLowerCase().includes(q)
      );
    });
  }, [devices, routers, filterQuery, activeOnly]);

  // Calculate Node Coordinates based on layout mode
  const { nodes, links } = useMemo(() => {
    const nodeList: TopologyNode[] = [];
    const linkList: TopologyLink[] = [];

    const CANVAS_WIDTH = 1200;
    const CANVAS_HEIGHT = 800;
    const centerX = CANVAS_WIDTH / 2;

    // 1. Gateway Node (WAN / Internet)
    const gatewayNode: TopologyNode = {
      id: 'gateway',
      type: 'gateway',
      label: 'WAN Internet',
      ip: '103.77.42.250',
      isOnline: true,
      x: centerX,
      y: layoutMode === 'tree' ? 80 : 100,
    };
    nodeList.push(gatewayNode);

    // 2. Main Router (Tenda 301)
    if (mainRouter) {
      const mainNode: TopologyNode = {
        id: mainRouter.id,
        type: 'main_router',
        label: mainRouter.label,
        ip: mainRouter.ip,
        isOnline: mainRouter.is_online === 1,
        latencyMs: mainRouter.latency_ms,
        uptime24h: mainRouter.uptime_24h,
        lastSeen: mainRouter.last_seen,
        parentId: 'gateway',
        x: centerX,
        y: layoutMode === 'tree' ? 220 : 380,
      };
      nodeList.push(mainNode);
      linkList.push({
        sourceId: 'gateway',
        targetId: mainNode.id,
        x1: gatewayNode.x,
        y1: gatewayNode.y,
        x2: mainNode.x,
        y2: mainNode.y,
        active: mainNode.isOnline,
      });
    }

    // 3. Slave AP Routers
    const apNodes: TopologyNode[] = [];
    if (layoutMode === 'tree') {
      const apCount = apRouters.length;
      const totalWidth = 840;
      const step = apCount > 1 ? totalWidth / (apCount - 1) : 0;
      const startX = centerX - totalWidth / 2;

      apRouters.forEach((ap, idx) => {
        const apX = apCount === 1 ? centerX : startX + idx * step;
        const apY = 380;
        const node: TopologyNode = {
          id: ap.id,
          type: 'ap',
          label: ap.label,
          ip: ap.ip,
          isOnline: ap.is_online === 1,
          latencyMs: ap.latency_ms,
          uptime24h: ap.uptime_24h,
          lastSeen: ap.last_seen,
          parentId: mainRouter?.id,
          x: apX,
          y: apY,
        };
        apNodes.push(node);
        nodeList.push(node);

        if (mainRouter) {
          linkList.push({
            sourceId: mainRouter.id,
            targetId: node.id,
            x1: centerX,
            y1: 220,
            x2: apX,
            y2: apY,
            active: node.isOnline,
          });
        }
      });
    } else {
      // Radial Orbit Mode
      const apCount = apRouters.length;
      const radius = 180;
      const angleStep = (Math.PI * 2) / (apCount || 1);
      const angleOffset = Math.PI / 2; // start from bottom

      apRouters.forEach((ap, idx) => {
        const angle = angleOffset + idx * angleStep;
        const apX = centerX + Math.cos(angle) * radius;
        const apY = 380 + Math.sin(angle) * radius;

        const node: TopologyNode = {
          id: ap.id,
          type: 'ap',
          label: ap.label,
          ip: ap.ip,
          isOnline: ap.is_online === 1,
          latencyMs: ap.latency_ms,
          uptime24h: ap.uptime_24h,
          lastSeen: ap.last_seen,
          parentId: mainRouter?.id,
          x: apX,
          y: apY,
        };
        apNodes.push(node);
        nodeList.push(node);

        if (mainRouter) {
          linkList.push({
            sourceId: mainRouter.id,
            targetId: node.id,
            x1: centerX,
            y1: 380,
            x2: apX,
            y2: apY,
            active: node.isOnline,
          });
        }
      });
    }

    // 4. Cluster Client Devices under their AP or Main router
    // Include both Main Router and Slave APs as valid parent targets
    const allParentRouters = [
      ...(mainRouter ? [nodeList.find(n => n.id === mainRouter.id)!] : []),
      ...apNodes,
    ];
    const devicesByParent = new Map<string, DeviceData[]>();
    allParentRouters.forEach(p => devicesByParent.set(p.id, []));

    filteredDevices.forEach((dev, index) => {
      // Try matching device.label against router label or router IP
      let targetParent = allParentRouters.find(p => {
        if (!dev.label) return false;
        const dl = dev.label.toLowerCase();
        const pl = p.label.toLowerCase();
        return pl.includes(dl) || dl.includes(pl) || dev.label.includes(p.ip) || (p.ip === '192.168.0.2' && dl.includes('d-link')) || (p.ip === '192.168.0.1' && dl.includes('tenda'));
      });

      // Fallback: round-robin across slave APs (or all routers)
      if (!targetParent) {
        const pool = apNodes.length > 0 ? apNodes : allParentRouters;
        targetParent = pool[index % pool.length];
      }
      if (targetParent) {
        devicesByParent.get(targetParent.id)?.push(dev);
      }
    });

    allParentRouters.forEach(parent => {
      const devList = devicesByParent.get(parent.id) || [];
      const count = devList.length;
      if (count === 0) return;

      if (layoutMode === 'tree') {
        const spanWidth = Math.min(260, Math.max(120, count * 55));
        const devStartX = parent.x - spanWidth / 2;
        const devStep = count > 1 ? spanWidth / (count - 1) : 0;

        devList.forEach((dev, idx) => {
          const devX = count === 1 ? parent.x : devStartX + idx * devStep;
          // stagger row slightly for dense clusters
          const devY = 560 + (idx % 2) * 45;
          const active = isRecentlyActive(dev.last_seen);

          const devNode: TopologyNode = {
            id: `dev-${dev.mac}`,
            type: 'device',
            label: dev.vendor || dev.hostname || dev.ip,
            ip: dev.ip,
            mac: dev.mac,
            vendor: dev.vendor,
            hostname: dev.hostname,
            isOnline: active,
            lastSeen: dev.last_seen,
            parentId: parent.id,
            parentIp: parent.ip,
            parentLabel: parent.label,
            x: devX,
            y: devY,
          };
          nodeList.push(devNode);
          linkList.push({
            sourceId: parent.id,
            targetId: devNode.id,
            x1: parent.x,
            y1: parent.y,
            x2: devX,
            y2: devY,
            active,
          });
        });
      } else {
        // Radial distribution around each AP node
        const devRadius = 110;
        const devAngleStart = Math.atan2(parent.y - 380, parent.x - centerX) - 0.7;
        const devAngleSpan = 1.4;
        const devAngleStep = count > 1 ? devAngleSpan / (count - 1) : 0;

        devList.forEach((dev, idx) => {
          const angle = count === 1 ? devAngleStart + devAngleSpan / 2 : devAngleStart + idx * devAngleStep;
          const devX = parent.x + Math.cos(angle) * devRadius;
          const devY = parent.y + Math.sin(angle) * devRadius;
          const active = isRecentlyActive(dev.last_seen);

          const devNode: TopologyNode = {
            id: `dev-${dev.mac}`,
            type: 'device',
            label: dev.vendor || dev.hostname || dev.ip,
            ip: dev.ip,
            mac: dev.mac,
            vendor: dev.vendor,
            hostname: dev.hostname,
            isOnline: active,
            lastSeen: dev.last_seen,
            parentId: parent.id,
            parentIp: parent.ip,
            parentLabel: parent.label,
            x: devX,
            y: devY,
          };
          nodeList.push(devNode);
          linkList.push({
            sourceId: parent.id,
            targetId: devNode.id,
            x1: parent.x,
            y1: parent.y,
            x2: devX,
            y2: devY,
            active,
          });
        });
      }
    });

    return { nodes: nodeList, links: linkList };
  }, [mainRouter, apRouters, filteredDevices, layoutMode]);

  // Pan & Drag handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).tagName === 'svg' || (e.target as HTMLElement).classList.contains('canvas-bg')) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging) {
      setPan({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    }
  };

  const handleMouseUp = () => setIsDragging(false);

  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    panRef.current = pan;
  }, [pan]);

  // Attach non-passive native wheel listener to prevent page scrolling while zooming
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheelNative = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const rect = el.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const currentZoom = zoomRef.current;
      const currentPan = panRef.current;

      const zoomFactor = e.deltaY < 0 ? 1.15 : 0.87;
      const newZoom = Math.min(2.5, Math.max(0.35, currentZoom * zoomFactor));
      if (newZoom === currentZoom) return;

      // Zoom anchored to the exact mouse cursor location
      setPan({
        x: mouseX - (mouseX - currentPan.x) * (newZoom / currentZoom),
        y: mouseY - (mouseY - currentPan.y) * (newZoom / currentZoom),
      });
      setZoom(newZoom);
    };

    el.addEventListener('wheel', handleWheelNative, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheelNative);
    };
  }, []);

  const handleZoomBy = (factor: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    const newZoom = Math.min(2.5, Math.max(0.35, zoom * factor));
    if (newZoom === zoom) return;

    setPan(prevPan => ({
      x: centerX - (centerX - prevPan.x) * (newZoom / zoom),
      y: centerY - (centerY - prevPan.y) * (newZoom / zoom),
    }));
    setZoom(newZoom);
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        width: '100%',
        height: '680px',
        background: '#09090c',
        borderRadius: '16px',
        border: '1px solid rgba(255,255,255,0.08)',
        overflow: 'hidden',
        userSelect: 'none',
        boxShadow: 'inset 0 0 80px rgba(0,0,0,0.6)',
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      {/* Background Grid Pattern */}
      <svg
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', opacity: 0.25 }}
      >
        <defs>
          <pattern id="topo-grid" width="30" height="30" patternUnits="userSpaceOnUse">
            <path d="M 30 0 L 0 0 0 30" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
            <circle cx="0" cy="0" r="1.2" fill="rgba(45,244,255,0.3)" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#topo-grid)" />
      </svg>

      {/* Floating Canvas Controls */}
      <div
        style={{
          position: 'absolute',
          bottom: '20px',
          right: '20px',
          display: 'flex',
          gap: '6px',
          background: 'rgba(18,18,22,0.85)',
          backdropFilter: 'blur(12px)',
          border: '1px solid rgba(255,255,255,0.1)',
          padding: '6px',
          borderRadius: '10px',
          zIndex: 30,
        }}
      >
        <button
          onClick={() => handleZoomBy(1.2)}
          title="Zoom In"
          className="p-2 text-[#a1a1aa] hover:text-primary bg-transparent border-none rounded-lg cursor-pointer flex items-center transition-colors"
        >
          <ZoomIn size={16} />
        </button>
        <button
          onClick={() => handleZoomBy(0.8)}
          title="Zoom Out"
          className="p-2 text-[#a1a1aa] hover:text-primary bg-transparent border-none rounded-lg cursor-pointer flex items-center transition-colors"
        >
          <ZoomOut size={16} />
        </button>
        <button
          onClick={handleResetView}
          title="Reset View"
          style={{
            padding: '7px',
            background: 'transparent',
            border: 'none',
            color: '#a1a1aa',
            borderRadius: '6px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
          }}
          onMouseEnter={e => (e.currentTarget.style.color = '#2df4ff')}
          onMouseLeave={e => (e.currentTarget.style.color = '#a1a1aa')}
        >
          <Maximize2 size={16} />
        </button>
      </div>

      {/* Main SVG Interactive Graph Canvas */}
      <svg
        className="canvas-bg"
        style={{
          width: '100%',
          height: '100%',
          cursor: isDragging ? 'grabbing' : 'grab',
        }}
      >
        <defs>
          {/* Glowing Gradients */}
          <linearGradient id="link-grad-active" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#2df4ff" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.8" />
          </linearGradient>
          <linearGradient id="link-grad-inactive" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ef4444" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#71717a" stopOpacity="0.2" />
          </linearGradient>

          {/* Glowing filter */}
          <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        <g
          transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}
          style={{ transition: isDragging ? 'none' : 'transform 0.15s ease-out' }}
        >
          {/* Render Connection Links */}
          {links.map((link, idx) => {
            const isHighlighted =
              hoveredNodeId === link.sourceId ||
              hoveredNodeId === link.targetId ||
              selectedNodeId === link.sourceId ||
              selectedNodeId === link.targetId;

            // Curved cubic bezier path
            const midY = (link.y1 + link.y2) / 2;
            const pathData = `M ${link.x1} ${link.y1} C ${link.x1} ${midY}, ${link.x2} ${midY}, ${link.x2} ${link.y2}`;

            return (
              <g key={`link-${link.sourceId}-${link.targetId}-${idx}`}>
                {/* Background glow line */}
                <path
                  d={pathData}
                  fill="none"
                  stroke={link.active ? (isHighlighted ? '#2df4ff' : 'rgba(45,244,255,0.25)') : 'rgba(239,68,68,0.2)'}
                  strokeWidth={isHighlighted ? 3 : 1.5}
                  strokeDasharray={link.active ? 'none' : '4 4'}
                  filter={isHighlighted ? 'url(#glow)' : undefined}
                />

                {/* Animated Data-Packet Pulse traveling along active links */}
                {link.active && (
                  <circle r={isHighlighted ? 3.5 : 2.5} fill="#2df4ff" filter="url(#glow)">
                    <animateMotion
                      path={pathData}
                      dur={`${2.0 + (idx % 3) * 0.5}s`}
                      repeatCount="indefinite"
                      rotate="auto"
                    />
                  </circle>
                )}
              </g>
            );
          })}

          {/* Render Nodes */}
          {nodes.map(node => {
            const isSelected = selectedNodeId === node.id;
            const isHovered = hoveredNodeId === node.id;
            const isMain = node.type === 'main_router';
            const isAP = node.type === 'ap';
            const isGateway = node.type === 'gateway';
            const isDev = node.type === 'device';
            const isNative = Boolean(currentDeviceIp && (node.ip === currentDeviceIp || node.mac === currentDeviceIp));

            // Colors
            let themeColor = '#2df4ff';
            if (isGateway) themeColor = '#a855f7';
            else if (isMain) themeColor = '#2df4ff';
            else if (isAP) themeColor = '#3b82f6';
            else if (isNative) themeColor = '#2df4ff';
            else if (node.isOnline) themeColor = '#10b981';
            else themeColor = '#71717a';

            if (!node.isOnline && !isNative) themeColor = '#ef4444';

            const nodeRadius = isGateway ? 28 : isMain ? 32 : isAP ? 26 : isNative ? 22 : 18;

            const IconComponent =
              isGateway
                ? Globe
                : isMain
                ? RouterIcon
                : isAP
                ? Wifi
                : getDeviceIcon(node.vendor || '', node.hostname || '');

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                onClick={e => {
                  e.stopPropagation();
                  onSelectNode(isSelected ? null : node);
                }}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId(null)}
                style={{ cursor: 'pointer' }}
              >
                {/* Native Device Glowing Double Halo */}
                {isNative && (
                  <circle
                    r={nodeRadius + 10}
                    fill="none"
                    stroke="#2df4ff"
                    strokeWidth="1.5"
                    strokeDasharray="4 3"
                    className="pulse-green"
                  />
                )}

                {/* Outer Ring & Pulse for Online Nodes */}
                {node.isOnline && (
                  <circle
                    r={nodeRadius + 6}
                    fill="none"
                    stroke={themeColor}
                    strokeWidth="1.5"
                    opacity={isSelected || isHovered ? 0.8 : 0.3}
                    className={isMain || isGateway || isNative ? 'pulse-glow' : undefined}
                  />
                )}

                {/* Node Background Base */}
                <circle
                  r={nodeRadius}
                  fill="#121216"
                  stroke={isSelected || isNative ? '#2df4ff' : themeColor}
                  strokeWidth={isSelected || isNative ? 2.5 : isHovered ? 2 : 1.5}
                  filter={isSelected || isHovered || isNative ? 'url(#glow)' : undefined}
                />

                {/* Center Icon */}
                <foreignObject
                  x={-nodeRadius + 4}
                  y={-nodeRadius + 4}
                  width={(nodeRadius - 4) * 2}
                  height={(nodeRadius - 4) * 2}
                  style={{ pointerEvents: 'none' }}
                >
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: themeColor,
                    }}
                  >
                    <IconComponent size={isMain ? 20 : isGateway ? 18 : isAP ? 16 : 13} />
                  </div>
                </foreignObject>

                {/* Live Latency Badge for Routers */}
                {(isMain || isAP) && node.latencyMs !== undefined && (
                  <g transform={`translate(${nodeRadius - 4}, ${-nodeRadius + 4})`}>
                    <rect
                      x="-14"
                      y="-8"
                      width="28"
                      height="16"
                      rx="8"
                      fill="#18181b"
                      stroke={themeColor}
                      strokeWidth="1"
                    />
                    <text
                      textAnchor="middle"
                      y="3.5"
                      fill="#fafafa"
                      fontSize="8.5"
                      fontWeight="700"
                      fontFamily="monospace"
                    >
                      {Math.round(node.latencyMs)}ms
                    </text>
                  </g>
                )}

                {/* Label Underneath Node */}
                <text
                  y={nodeRadius + 15}
                  textAnchor="middle"
                  fill={isNative ? '#2df4ff' : isSelected ? '#ffffff' : '#e4e4e7'}
                  fontSize={isMain || isGateway ? 12 : isAP ? 11 : 9.5}
                  fontWeight={isMain || isGateway || isNative ? 700 : 600}
                >
                  {isNative ? `★ ${node.label} (You)` : node.label.length > 20 ? `${node.label.slice(0, 18)}…` : node.label}
                </text>

                {/* IP Subtitle */}
                <text
                  y={nodeRadius + 27}
                  textAnchor="middle"
                  fill={isNative ? '#2df4ff' : '#71717a'}
                  fontSize="9"
                  fontFamily="monospace"
                  fontWeight={isNative ? 600 : 400}
                >
                  {node.ip}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {/* Global CSS for Animations */}
      <style>{`
        @keyframes pulseRing {
          0% { transform: scale(0.95); opacity: 0.8; }
          50% { transform: scale(1.08); opacity: 0.3; }
          100% { transform: scale(0.95); opacity: 0.8; }
        }
        .pulse-glow {
          animation: pulseRing 3s ease-in-out infinite;
          transform-origin: center;
        }
      `}</style>
    </div>
  );
}
