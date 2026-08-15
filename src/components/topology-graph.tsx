'use client';

import React, { useState, useRef, useMemo, useEffect } from 'react';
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
} from 'lucide-react';
import { isRecentlyActive } from '@/lib/time';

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
  label: string;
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

  const mainRouter = useMemo(() => routers.find(r => r.ip === '192.168.0.1') ?? routers[0], [routers]);
  const apRouters = useMemo(() => routers.filter(r => r.id !== mainRouter?.id), [routers, mainRouter]);

  const filteredDevices = useMemo(() => {
    const q = filterQuery.toLowerCase().trim();
    return devices.filter(d => {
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

  const { nodes, links } = useMemo(() => {
    const nodeList: TopologyNode[] = [];
    const linkList: TopologyLink[] = [];

    const CANVAS_WIDTH = 1200;
    const centerX = CANVAS_WIDTH / 2;

    // 1. Gateway Node
    const gatewayNode: TopologyNode = {
      id: 'gateway',
      type: 'gateway',
      label: 'WAN Gateway',
      ip: '103.77.42.250',
      isOnline: true,
      x: centerX,
      y: layoutMode === 'tree' ? 80 : 100,
    };
    nodeList.push(gatewayNode);

    // 2. Main Router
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
        y: layoutMode === 'tree' ? 210 : 380,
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
      const totalWidth = 800;
      const step = apCount > 1 ? totalWidth / (apCount - 1) : 0;
      const startX = centerX - totalWidth / 2;

      apRouters.forEach((ap, idx) => {
        const apX = apCount === 1 ? centerX : startX + idx * step;
        const apY = 360;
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
            y1: 210,
            x2: apX,
            y2: apY,
            active: node.isOnline,
          });
        }
      });
    } else {
      const apCount = apRouters.length;
      const radius = 170;
      const angleStep = (Math.PI * 2) / (apCount || 1);
      const angleOffset = Math.PI / 2;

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

    // 4. Device Nodes
    const allApNodes = mainRouter ? [nodeList.find(n => n.id === mainRouter.id)!, ...apNodes] : apNodes;
    const deviceMap = new Map<string, DeviceData[]>();
    allApNodes.forEach(ap => deviceMap.set(ap.id, []));

    filteredDevices.forEach(d => {
      let matchedAp = allApNodes.find(
        ap => d.label && (ap.label.toLowerCase() === d.label.toLowerCase() || ap.ip === d.label)
      );
      if (!matchedAp && mainRouter) {
        matchedAp = allApNodes.find(ap => ap.id === mainRouter.id);
      }
      if (!matchedAp && allApNodes.length > 0) {
        matchedAp = allApNodes[0];
      }
      if (matchedAp) {
        deviceMap.get(matchedAp.id)?.push(d);
      }
    });

    allApNodes.forEach(parent => {
      const devList = deviceMap.get(parent.id) || [];
      const count = devList.length;
      if (count === 0) return;

      if (layoutMode === 'tree') {
        const fanSpan = Math.min(220, Math.max(70, count * 36));
        const step = count > 1 ? fanSpan / (count - 1) : 0;
        const startX = parent.x - fanSpan / 2;

        devList.forEach((dev, idx) => {
          const devX = count === 1 ? parent.x : startX + idx * step;
          const devY = parent.y + 130 + (idx % 2 === 1 ? 24 : 0);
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

      const zoomFactor = e.deltaY < 0 ? 1.12 : 0.89;
      const newZoom = Math.min(2.5, Math.max(0.35, currentZoom * zoomFactor));
      if (newZoom === currentZoom) return;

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
      className="surface-card relative w-full h-full min-h-0 overflow-hidden select-none"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      {/* Floating Canvas Controls */}
      <div className="absolute bottom-3 right-3 flex items-center gap-1 bg-zinc-900/90 border border-white/[0.08] p-1 rounded-md z-30 shadow-md">
        <button
          onClick={() => handleZoomBy(1.2)}
          title="Zoom In"
          className="p-1.5 text-zinc-400 hover:text-white rounded hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <ZoomIn size={14} />
        </button>
        <button
          onClick={() => handleZoomBy(0.8)}
          title="Zoom Out"
          className="p-1.5 text-zinc-400 hover:text-white rounded hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <ZoomOut size={14} />
        </button>
        <button
          onClick={handleResetView}
          title="Reset View"
          className="p-1.5 text-zinc-400 hover:text-white rounded hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <Maximize2 size={14} />
        </button>
      </div>

      {/* Main SVG Graph Canvas */}
      <svg
        className="canvas-bg w-full h-full"
        style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
      >
        <g
          transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}
          style={{ transition: isDragging ? 'none' : 'transform 0.12s ease-out' }}
        >
          {/* Render Connection Links */}
          {links.map((link, idx) => {
            const isHighlighted =
              hoveredNodeId === link.sourceId ||
              hoveredNodeId === link.targetId ||
              selectedNodeId === link.sourceId ||
              selectedNodeId === link.targetId;

            const midY = (link.y1 + link.y2) / 2;
            const pathData = `M ${link.x1} ${link.y1} C ${link.x1} ${midY}, ${link.x2} ${midY}, ${link.x2} ${link.y2}`;

            return (
              <g key={`link-${link.sourceId}-${link.targetId}-${idx}`}>
                <path
                  d={pathData}
                  fill="none"
                  stroke={link.active ? (isHighlighted ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.15)') : 'rgba(239,68,68,0.25)'}
                  strokeWidth={isHighlighted ? 2 : 1}
                  strokeDasharray={link.active ? 'none' : '3 3'}
                />

                {link.active && (
                  <circle r={1.5} fill="#ffffff" opacity={0.6}>
                    <animateMotion
                      path={pathData}
                      dur={`${2.5 + (idx % 3) * 0.4}s`}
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
            const isNative = Boolean(currentDeviceIp && (node.ip === currentDeviceIp || node.mac === currentDeviceIp));

            let strokeColor = 'rgba(255, 255, 255, 0.15)';
            if (isSelected) strokeColor = '#ffffff';
            else if (isNative) strokeColor = '#3b82f6';
            else if (!node.isOnline) strokeColor = '#ef4444';

            const nodeRadius = isGateway ? 24 : isMain ? 28 : isAP ? 22 : isNative ? 19 : 16;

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
                {/* Node Background Base */}
                <circle
                  r={nodeRadius}
                  fill="#111114"
                  stroke={strokeColor}
                  strokeWidth={isSelected ? 2 : 1}
                />

                {/* Center Icon */}
                <foreignObject
                  x={-nodeRadius + 3}
                  y={-nodeRadius + 3}
                  width={(nodeRadius - 3) * 2}
                  height={(nodeRadius - 3) * 2}
                  style={{ pointerEvents: 'none' }}
                >
                  <div className="w-full h-full flex items-center justify-center text-zinc-300">
                    <IconComponent size={isMain ? 17 : isGateway ? 15 : isAP ? 14 : 12} />
                  </div>
                </foreignObject>

                {/* Status Dot */}
                <circle
                  cx={nodeRadius - 2}
                  cy={-nodeRadius + 2}
                  r={3}
                  fill={node.isOnline ? '#10b981' : '#ef4444'}
                />

                {/* Label Underneath Node */}
                <text
                  y={nodeRadius + 13}
                  textAnchor="middle"
                  fill={isNative ? '#60a5fa' : isSelected ? '#ffffff' : '#d4d4d8'}
                  fontSize={isMain || isGateway ? 11 : isAP ? 10 : 9}
                  fontWeight={isMain || isGateway || isNative ? 600 : 500}
                >
                  {isNative ? `You (${node.label})` : node.label.length > 18 ? `${node.label.slice(0, 16)}…` : node.label}
                </text>

                {/* IP Subtitle */}
                <text
                  y={nodeRadius + 24}
                  textAnchor="middle"
                  fill="#71717a"
                  fontSize="8.5"
                  fontFamily="monospace"
                >
                  {node.ip}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
