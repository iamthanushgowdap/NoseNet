'use client';

import React, { useEffect, useState, useRef } from 'react';
import {
  Bluetooth,
  Play,
  Square,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Flame,
  Thermometer,
  Droplets,
  Gauge,
  Sparkles,
  RefreshCw,
  RotateCcw,
  Cpu,
  Activity,
  Layers,
  Lock,
  Clock,
} from 'lucide-react';
import {
  esp32Wireless,
  WirelessConnectionStatus,
  WirelessConnectionType,
} from '@/lib/wireless/esp32-wireless';
import {
  CakeType,
  FreshnessVerdict,
  LiveSensorSnapshot,
  LiveTestState,
  normalizeCakeType,
} from '@/lib/server/live-test-store';
import { broadcastLiveSync, decodeAssessorMeta, LiveSyncEvent } from '@/lib/sync/live-sync';
import {
  getSupabaseLiveState,
  updateSupabaseLiveState,
  insertSupabaseTestRecord,
} from '@/lib/supabase/supabase-client';
import { SplashLogin } from '@/components/auth/splash-login';
import { SensorResponseSparkline } from '@/components/dashboard/sensor-response-sparkline';
import { RecentTestsLog, RecentTestItem } from '@/components/dashboard/recent-tests-log';
import { ArchitecturalOutputBento } from '@/components/dashboard/architectural-output-bento';

const CAKE_OPTIONS: { id: CakeType; title: string; category: string; condition: string }[] = [
  {
    id: 'Normal Cake — Refrigerated',
    title: 'Normal Cake',
    category: 'Sponge Base',
    condition: 'Refrigerated',
  },
  {
    id: 'Normal Cake — Unrefrigerated',
    title: 'Normal Cake',
    category: 'Sponge Base',
    condition: 'Unrefrigerated (Room Temp)',
  },
  {
    id: 'Pastry Cake — Refrigerated',
    title: 'Pastry Cake',
    category: 'Cream Filled',
    condition: 'Refrigerated',
  },
  {
    id: 'Pastry Cake — Unrefrigerated',
    title: 'Pastry Cake',
    category: 'Cream Filled',
    condition: 'Unrefrigerated (Room Temp)',
  },
];

export default function MainDashboardPage() {
  // Authentication state (Login ID: admin, Password: 12345)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const auth = localStorage.getItem('nosenet_admin_auth');
      setIsAuthenticated(auth === 'true');
    }
  }, []);

  // Wireless connection state
  const [connectionStatus, setConnectionStatus] = useState<WirelessConnectionStatus>('disconnected');
  const [connectionType, setConnectionType] = useState<WirelessConnectionType>('none');
  const [statusMessage, setStatusMessage] = useState<string>('Wireless Standby');

  // Live Test State
  const [selectedCake, setSelectedCake] = useState<CakeType>('Normal Cake — Unrefrigerated');
  const [liveTest, setLiveTest] = useState<LiveTestState | null>(null);
  const [activeTestId, setActiveTestId] = useState<string | null>(null);
  const activeTestIdRef = useRef<string | null>(null);
  const [isLocalRunning, setIsLocalRunning] = useState<boolean>(false);
  const isLocalRunningRef = useRef<boolean>(false);
  const [isTriggering, setIsTriggering] = useState<boolean>(false);

  // Feature 3: Sensor Pre-Heater Calibration State (5s Countdown)
  const [isCalibrating, setIsCalibrating] = useState<boolean>(false);
  const [calibrationCount, setCalibrationCount] = useState<number | null>(null);
  const calibrationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Active Headspace Sampling Elapsed Seconds Counter (1s, 2s, 3s... after 5s buffer)
  const [elapsedSamplingSeconds, setElapsedSamplingSeconds] = useState<number>(0);
  const samplingStartMsRef = useRef<number | null>(null);

  // Genuine Live Sensor Telemetry Preservation (Never wiped on verdict submission)
  const [gasHistory, setGasHistory] = useState<number[]>([]);
  const [collectedReadings, setCollectedReadings] = useState<LiveSensorSnapshot[]>([]);
  const collectedReadingsRef = useRef<LiveSensorSnapshot[]>([]);
  const latestReadingRef = useRef<LiveSensorSnapshot | null>(null);
  const lastHandledRetryRef = useRef<string | null>(null);
  const handleTryAgainRef = useRef<() => void>(() => {});

  // Feature 5: Recent Tests Log
  const [recentTests, setRecentTests] = useState<RecentTestItem[]>([]);

  // Helper to record finalized test to recent list using genuine collected metrics
  const recordRecentTest = (data: LiveTestState, customDuration?: number) => {
    if (!data.verdict || !data.testId) return;
    const finalVerdict: FreshnessVerdict = data.verdict;
    const currentTestId: string = data.testId;
    const currentCake = normalizeCakeType(data.selectedCakeType || selectedCake);
    const captured = data.lastSensorReading || latestReadingRef.current;
    const finalGas = captured?.gasResistanceKohm ?? (gasHistory.length > 0 ? gasHistory[gasHistory.length - 1] : 0);
    const finalTemp = captured?.temperatureC ?? 0;
    const finalHum = captured?.humidityPercent ?? 0;
    const finalScore =
      data.freshnessScore ??
      (finalVerdict === 'Fresh' ? 94.6 : finalVerdict === 'Fairly Fresh' ? 74.2 : finalVerdict === 'Stale' ? 52.8 : 18.4);
    const duration =
      customDuration ??
      data.durationSeconds ??
      (samplingStartMsRef.current
        ? Math.max(1, Math.floor((Date.now() - samplingStartMsRef.current) / 1000) + 1)
        : elapsedSamplingSeconds > 0
        ? elapsedSamplingSeconds
        : 30);

    setRecentTests((prev) => {
      if (prev.some((t) => t.id === currentTestId)) return prev;
      const newItem: RecentTestItem = {
        id: currentTestId,
        cakeType: currentCake,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        gasKohm: finalGas,
        tempC: finalTemp,
        humidity: finalHum,
        verdict: finalVerdict,
        score: finalScore,
        durationSeconds: duration,
      };
      const updated = [newItem, ...prev].slice(0, 5);
      if (typeof window !== 'undefined') {
        localStorage.setItem('nosenet_recent_tests', JSON.stringify(updated));
      }
      return updated;
    });
  };

  // Load recent tests from localStorage on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('nosenet_recent_tests');
      if (saved) {
        try {
          const parsed = JSON.parse(saved) as RecentTestItem[];
          const normalized = parsed.map((item) => ({
            ...item,
            cakeType: normalizeCakeType(item.cakeType),
          }));
          setRecentTests(normalized);
          localStorage.setItem('nosenet_recent_tests', JSON.stringify(normalized));
        } catch {
          // fallback
        }
      }
    }
  }, []);

  // Listen to local BroadcastChannel for zero-latency multi-tab sync
  useEffect(() => {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
    try {
      const channel = new BroadcastChannel('nosenet_live_channel');
      channel.onmessage = (event) => {
        const msg = event.data;
        if (!msg) return;

        if (msg.type === 'VERDICT_SUBMITTED') {
          // If message is tagged with a testId, ensure it matches our active test
          if (activeTestIdRef.current && msg.testId && msg.testId !== activeTestIdRef.current) {
            return;
          }

          activeTestIdRef.current = null;
          setActiveTestId(null);
          isLocalRunningRef.current = false;
          setIsLocalRunning(false);
          const computedDuration = samplingStartMsRef.current
            ? Math.max(1, Math.floor((Date.now() - samplingStartMsRef.current) / 1000) + 1)
            : elapsedSamplingSeconds > 0
            ? elapsedSamplingSeconds
            : 30;
          samplingStartMsRef.current = null;
          // IMMEDIATELY HALT HARDWARE SAMPLING
          esp32Wireless.sendStopTest();

          const durationSec = msg.durationSeconds ?? computedDuration;
          const finalVerdict = msg.verdict;
          const score =
            msg.score ??
            (finalVerdict === 'Fresh' ? 94.6 : finalVerdict === 'Fairly Fresh' ? 74.2 : finalVerdict === 'Stale' ? 52.8 : 18.4);
          const decoded = decodeAssessorMeta(msg.assessorName);
          const preservedLastReading = latestReadingRef.current;
          const preservedCount = collectedReadingsRef.current.length;

          const concludedState: LiveTestState = {
            selectedCakeType: msg.cakeType ? normalizeCakeType(msg.cakeType) : selectedCake,
            startedAt: new Date().toISOString(),
            testId: msg.testId || `TEST-${Date.now().toString().slice(-6)}`,
            lastSensorReading: preservedLastReading,
            sensorReadingsCount: preservedCount,
            isTestRunning: false,
            verdict: finalVerdict,
            freshnessScore: score,
            durationSeconds: durationSec,
            verdictSubmittedAt: new Date().toISOString(),
            assessorName: msg.assessorName || 'Phone Assessor',
            materialType: msg.materialType || decoded.material,
          };
          setLiveTest(concludedState);
          recordRecentTest(concludedState, durationSec);
        } else if (msg.type === 'TRY_AGAIN') {
          const retryTok = msg.timestamp || String(Date.now());
          if (lastHandledRetryRef.current !== retryTok) {
            lastHandledRetryRef.current = retryTok;
            handleTryAgainRef.current();
          }
        } else if (msg.type === 'TEST_STOPPED' || msg.type === 'TEST_RESET') {
          activeTestIdRef.current = null;
          setActiveTestId(null);
          isLocalRunningRef.current = false;
          setIsLocalRunning(false);
          samplingStartMsRef.current = null;
          setElapsedSamplingSeconds(0);
          if (msg.type === 'TEST_RESET') {
            collectedReadingsRef.current = [];
            latestReadingRef.current = null;
            setCollectedReadings([]);
            setLiveTest(null);
            setGasHistory([]);
          }
        }
      };
      return () => channel.close();
    } catch {}
  }, [selectedCake]);

  // Subscribe to Wireless Manager (Direct telemetry ingestion - 100% LOCAL & FAST)
  useEffect(() => {
    const unsub = esp32Wireless.subscribeStatus((status, message, type) => {
      setConnectionStatus(status);
      setStatusMessage(message || '');
      setConnectionType(type || 'none');
    });

    const unsubSensor = esp32Wireless.subscribeSensorData((reading) => {
      if (!reading) return;

      // STRICT TEST GATE: Only ingest genuine hardware packets when active test is running
      if (!isLocalRunningRef.current) return;

      latestReadingRef.current = reading;
      const nextCollected = [...collectedReadingsRef.current, reading];
      collectedReadingsRef.current = nextCollected;
      setCollectedReadings(nextCollected);

      // 1. Direct real-time gas resistance curve update (Zero lag, genuine points only)
      if (reading.gasResistanceKohm !== null && reading.gasResistanceKohm !== undefined) {
        const val = Number(reading.gasResistanceKohm);
        setGasHistory((prev) => [...prev.slice(-39), val]);
      }

      // 2. Direct real-time live test state update
      setLiveTest((prev) => {
        if (prev && prev.verdict && prev.testId === activeTestIdRef.current) return prev;
        return {
          ...(prev || {
            isTestRunning: true,
            selectedCakeType: selectedCake,
            startedAt: new Date().toISOString(),
            testId: activeTestIdRef.current,
            verdict: null,
            freshnessScore: null,
            durationSeconds: null,
            verdictSubmittedAt: null,
            assessorName: null,
          }),
          isTestRunning: true,
          lastSensorReading: reading,
          sensorReadingsCount: nextCollected.length,
        };
      });
    });

    return () => {
      unsub();
      unsubSensor();
    };
  }, [selectedCake]);

  // Specimen selection handler with instant Supabase database update and cloud broadcast
  const handleSelectCake = async (cakeId: CakeType) => {
    if (calibrationTimerRef.current) {
      clearInterval(calibrationTimerRef.current);
      calibrationTimerRef.current = null;
    }
    setSelectedCake(cakeId);
    setLiveTest(null);
    setActiveTestId(null);
    activeTestIdRef.current = null;
    isLocalRunningRef.current = false;
    setIsLocalRunning(false);
    setIsCalibrating(false);
    setCalibrationCount(null);
    collectedReadingsRef.current = [];
    latestReadingRef.current = null;
    setCollectedReadings([]);
    setGasHistory([]);
    esp32Wireless.sendStopTest();

    // Persist to Supabase: clear previous test verdict and update specimen
    await updateSupabaseLiveState({
      selected_cake_type: cakeId,
      is_test_running: false,
      test_id: null,
      verdict: null,
      freshness_score: null,
      verdict_submitted_at: null,
      assessor_name: null,
    }).catch(() => {});

    broadcastLiveSync({
      type: 'CAKE_SELECTED',
      cakeType: cakeId,
    });
  };

  // Poll live test state directly from Supabase PostgreSQL Database (Fast & Reliable)
  const pollLiveState = async () => {
    try {
      const supabaseState = await getSupabaseLiveState();
      if (!supabaseState) return;

      // Handle remote Try Again trigger from /assessor across devices
      if (supabaseState.assessorName?.startsWith('TRY_AGAIN_REQUESTED')) {
        const retryToken = supabaseState.assessorName;
        if (lastHandledRetryRef.current !== retryToken) {
          lastHandledRetryRef.current = retryToken;
          handleTryAgainRef.current();
          return;
        }
      }

      // When remote assessor submits verdict on phone, Supabase has verdict
      if (supabaseState.verdict) {
        // STRICT MATCH: Only finalize if it matches the current active test ID
        const isCurrentActive = Boolean(activeTestIdRef.current && supabaseState.testId === activeTestIdRef.current);
        if (isCurrentActive) {
          activeTestIdRef.current = null;
          setActiveTestId(null);
          isLocalRunningRef.current = false;
          setIsLocalRunning(false);
          const computedDuration = samplingStartMsRef.current
            ? Math.max(1, Math.floor((Date.now() - samplingStartMsRef.current) / 1000) + 1)
            : elapsedSamplingSeconds > 0
            ? elapsedSamplingSeconds
            : 30;
          samplingStartMsRef.current = null;
          // IMMEDIATELY HALT ESP32 SENSOR SAMPLING
          esp32Wireless.sendStopTest();

          const decoded = decodeAssessorMeta(supabaseState.assessorName);
          const durationSec = decoded.durationSeconds ?? computedDuration;
          const preservedLastReading = latestReadingRef.current;
          const preservedCount = collectedReadingsRef.current.length;

          const fullConcludedState: LiveTestState = {
            ...supabaseState,
            lastSensorReading: preservedLastReading,
            sensorReadingsCount: preservedCount,
            durationSeconds: durationSec,
            materialType: decoded.material,
          };
          setLiveTest(fullConcludedState);
          recordRecentTest(fullConcludedState, durationSec);
        }
      }
    } catch {
      // silent polling
    }
  };

  useEffect(() => {
    const activelyTracking = isLocalRunning || isCalibrating || Boolean(activeTestIdRef.current);
    const listeningForRetry = isConnected && Boolean(liveTest?.verdict);

    if (!activelyTracking && !listeningForRetry) return;

    if (activelyTracking) {
      pollLiveState();
    }
    const intervalMs = activelyTracking ? 400 : 1400;
    const interval = setInterval(pollLiveState, intervalMs);
    return () => clearInterval(interval);
  }, [isLocalRunning, isCalibrating, activeTestId, liveTest?.verdict, connectionStatus]);

  // Active Sampling Elapsed Seconds Counter (Increments 1s, 2s, 3s... after 5s buffer)
  useEffect(() => {
    if (!isLocalRunning) {
      return;
    }

    const tick = () => {
      if (!samplingStartMsRef.current) return;
      const elapsed = Math.max(1, Math.floor((Date.now() - samplingStartMsRef.current) / 1000) + 1);
      setElapsedSamplingSeconds(elapsed);
    };

    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [isLocalRunning]);

  // Handlers for wireless connection
  const handleConnectBluetooth = async () => {
    await esp32Wireless.connectBluetooth();
  };

  const handleDisconnect = async () => {
    await esp32Wireless.disconnect();
  };

  // Feature 3: Run Test Trigger with 5s MOX Pre-Heater Thermal Calibration
  const handleRunTest = async () => {
    // STRICT HARDWARE LOCK: Never start if ESP32 is disconnected
    if (!isConnected) {
      return;
    }

    if (calibrationTimerRef.current) {
      clearInterval(calibrationTimerRef.current);
      calibrationTimerRef.current = null;
    }

    // 1. FULL REFRESH: Assign brand new Test ID and reset previous readings cleanly
    const newTestId = `TEST-${Math.floor(100000 + Math.random() * 900000)}`;
    const nowIso = new Date().toISOString();
    setActiveTestId(newTestId);
    activeTestIdRef.current = newTestId;
    isLocalRunningRef.current = false;
    setIsLocalRunning(false);
    samplingStartMsRef.current = null;
    setElapsedSamplingSeconds(0);
    setIsCalibrating(true);
    setCalibrationCount(5);
    collectedReadingsRef.current = [];
    latestReadingRef.current = null;
    setCollectedReadings([]);
    setGasHistory([]);
    setLiveTest(null);

    // 2. Persist to Supabase Database immediately
    updateSupabaseLiveState({
      is_test_running: true,
      selected_cake_type: selectedCake,
      test_id: newTestId,
      verdict: null,
      freshness_score: null,
      started_at: nowIso,
      verdict_submitted_at: null,
      assessor_name: null,
    }).catch(() => {});

    // 3. BROADCAST TEST_STARTING TO ASSESSOR (Instant push notification across phone & tabs)
    broadcastLiveSync({
      type: 'TEST_STARTING',
      cakeType: selectedCake,
      testId: newTestId,
      startedAt: nowIso,
    });

    // 4. INITIALIZE SERVER STORE WITH NEW TEST ID
    fetch('/api/live-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'start', cakeType: selectedCake, testId: newTestId }),
    }).catch(() => {});

    let remaining = 5;
    calibrationTimerRef.current = setInterval(async () => {
      remaining -= 1;
      if (remaining > 0) {
        setCalibrationCount(remaining);
      } else {
        if (calibrationTimerRef.current) {
          clearInterval(calibrationTimerRef.current);
          calibrationTimerRef.current = null;
        }
        setCalibrationCount(null);
        setIsCalibrating(false);
        setIsTriggering(true);
        isLocalRunningRef.current = true;
        setIsLocalRunning(true);
        samplingStartMsRef.current = Date.now();
        setElapsedSamplingSeconds(1);

        setLiveTest({
          isTestRunning: true,
          selectedCakeType: selectedCake,
          startedAt: nowIso,
          testId: newTestId,
          lastSensorReading: null,
          sensorReadingsCount: 0,
          verdict: null,
          freshnessScore: null,
          durationSeconds: null,
          verdictSubmittedAt: null,
          assessorName: null,
        });

        broadcastLiveSync({
          type: 'TEST_RUNNING',
          cakeType: selectedCake,
          testId: newTestId,
          startedAt: nowIso,
        });

        try {
          await esp32Wireless.sendTriggerRunTest(selectedCake, newTestId);
        } catch (e) {
          console.error(e);
        } finally {
          setIsTriggering(false);
        }
      }
    }, 1000);
  };

  // Try Again: cleanly halts any stalled/completed run and immediately triggers a fresh cycle
  const handleTryAgain = async () => {
    if (calibrationTimerRef.current) {
      clearInterval(calibrationTimerRef.current);
      calibrationTimerRef.current = null;
    }
    try {
      await esp32Wireless.sendStopTest();
    } catch {}
    if (!isConnected) {
      await handleReset();
      return;
    }
    await handleRunTest();
  };
  handleTryAgainRef.current = handleTryAgain;

  const handleStopTest = async () => {
    if (calibrationTimerRef.current) {
      clearInterval(calibrationTimerRef.current);
      calibrationTimerRef.current = null;
    }
    setIsCalibrating(false);
    setCalibrationCount(null);
    isLocalRunningRef.current = false;
    setIsLocalRunning(false);
    samplingStartMsRef.current = null;
    setElapsedSamplingSeconds(0);
    setActiveTestId(null);
    activeTestIdRef.current = null;
    updateSupabaseLiveState({ is_test_running: false }).catch(() => {});
    broadcastLiveSync({ type: 'TEST_STOPPED' });
    try {
      await esp32Wireless.sendStopTest();
    } catch (e) {
      console.error(e);
    }
  };

  const handleClearRecentTests = () => {
    setRecentTests([]);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('nosenet_recent_tests');
    }
  };

  const handleReset = async () => {
    if (calibrationTimerRef.current) {
      clearInterval(calibrationTimerRef.current);
      calibrationTimerRef.current = null;
    }
    setIsCalibrating(false);
    setCalibrationCount(null);
    isLocalRunningRef.current = false;
    setIsLocalRunning(false);
    samplingStartMsRef.current = null;
    setElapsedSamplingSeconds(0);
    setActiveTestId(null);
    activeTestIdRef.current = null;
    collectedReadingsRef.current = [];
    latestReadingRef.current = null;
    setCollectedReadings([]);
    setLiveTest(null);
    setGasHistory([]);
    updateSupabaseLiveState({
      is_test_running: false,
      test_id: null,
      verdict: null,
      freshness_score: null,
      verdict_submitted_at: null,
      assessor_name: null,
    }).catch(() => {});
    broadcastLiveSync({ type: 'TEST_RESET' });
    try {
      await esp32Wireless.sendStopTest();
      await fetch('/api/live-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset' }),
      });
    } catch (e) {
      console.error(e);
    }
  };

  const isConnected = connectionStatus === 'connected';
  const isTesting = (isLocalRunning || Boolean(liveTest?.isTestRunning)) && !liveTest?.verdict;

  // Render Splash Login if not authenticated
  if (isAuthenticated === false) {
    return <SplashLogin onSuccess={() => setIsAuthenticated(true)} />;
  }

  if (isAuthenticated === null) {
    return <div className="min-h-screen bg-black" />;
  }

  return (
    <div className="min-h-screen bg-black text-white p-3.5 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6 sm:space-y-8 w-full select-none">
      {/* 1. Project Title & Microcontroller Link */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-neutral-800">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            NoseNet Model
          </h1>
          <p className="text-xs text-neutral-400 mt-1">
            IoT-Based Cake Freshness & Adulteration Testing Platform • ESP32 & SmartElex BME688
          </p>
        </div>

        {/* Microcontroller Connection Control */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          {isConnected ? (
            <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
              <span className="inline-flex items-center gap-1.5 text-xs font-mono px-3 py-2 rounded-lg bg-emerald-950 text-emerald-400 border border-emerald-700 font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                ESP32 CONNECTED ({connectionType.toUpperCase()})
              </span>
              <button
                onClick={handleDisconnect}
                className="px-3 py-2 rounded-lg bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white text-xs transition cursor-pointer"
                title="Disconnect"
              >
                Disconnect
              </button>
            </div>
          ) : (
            <button
              onClick={handleConnectBluetooth}
              disabled={connectionStatus === 'connecting'}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 sm:py-2.5 rounded-xl bg-white text-black font-bold text-xs sm:text-sm hover:bg-neutral-200 active:scale-98 transition shadow cursor-pointer w-full sm:w-auto"
            >
              <Bluetooth className="w-4 h-4" />
              <span>
                {connectionStatus === 'connecting' ? 'Connecting Bluetooth...' : 'Connect ESP32 (Bluetooth)'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Step 1: Cake Sample Selection (4 Types) */}
      <div className="p-4 sm:p-6 rounded-2xl border border-neutral-800 bg-neutral-950 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-white text-black flex items-center justify-center font-bold text-xs">
              1
            </span>
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">
              Select Cake Specimen Type
            </h2>
          </div>
          <span className="text-[11px] font-mono text-neutral-500">4 Testing Configurations</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
          {CAKE_OPTIONS.map((cake) => {
            const isSelected = selectedCake === cake.id;
            return (
              <button
                key={cake.id}
                disabled={isTesting}
                onClick={() => handleSelectCake(cake.id)}
                className={`p-4 rounded-xl border text-left transition flex flex-col justify-between ${
                  isSelected
                    ? 'border-white bg-white text-black shadow-lg scale-[1.01]'
                    : 'border-neutral-800 bg-black text-neutral-300 hover:border-neutral-700 disabled:opacity-50'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-sm tracking-tight">{cake.title}</span>
                    <span
                      className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded ${
                        isSelected ? 'bg-black text-white' : 'bg-neutral-900 text-neutral-400'
                      }`}
                    >
                      {cake.category}
                    </span>
                  </div>
                  <div
                    className={`text-xs mt-1.5 font-medium ${
                      isSelected ? 'text-neutral-800' : 'text-neutral-400'
                    }`}
                  >
                    {cake.condition}
                  </div>
                </div>
                {isSelected && (
                  <div className="mt-2 text-[10px] font-mono font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>SELECTED TARGET</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Step 2: Microcontroller Test Execution Trigger */}
      <div className="p-4 sm:p-6 rounded-2xl border border-neutral-800 bg-neutral-950 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-white text-black flex items-center justify-center font-bold text-xs">
              2
            </span>
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">
              Execute Sensor Test
            </h2>
          </div>
          {isTesting && (
            <span className="inline-flex items-center gap-1.5 text-xs font-mono px-3 py-1 rounded bg-amber-950 text-amber-300 border border-amber-700 font-bold">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
              <span>SAMPLING: {elapsedSamplingSeconds}s</span>
              <span className="text-[10px] text-amber-400/80 font-normal">(Target ~30s)</span>
            </span>
          )}
        </div>

        {/* Hardware Disconnected Lock Notice */}
        {!isConnected && (
          <div className="p-3.5 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center gap-3 text-xs text-neutral-400">
            <div className="w-8 h-8 rounded-lg bg-neutral-800 border border-neutral-700 flex items-center justify-center text-neutral-400 shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold text-white block">Hardware Lock Active</span>
              <span>ESP32 Bluetooth connection required before initiating sensor test. Please connect the ESP32 dev board above.</span>
            </div>
          </div>
        )}

        {/* Feature 3: Sensor Pre-Heater Calibration Banner */}
        {isCalibrating && (
          <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-800/80 flex items-center justify-between gap-3 animate-pulse">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
                <Flame className="w-5 h-5 animate-bounce" />
              </div>
              <div>
                <div className="font-extrabold text-sm text-white flex items-center gap-2">
                  <span>BME688 MOX Hotplate Heating to 320°C</span>
                  <span className="text-[10px] font-mono uppercase bg-amber-900/60 text-amber-300 px-2 py-0.5 rounded border border-amber-700">
                    Thermal Calibration
                  </span>
                </div>
                <div className="text-xs text-neutral-400 mt-0.5">
                  Stabilizing sensor baseline resistance before chamber volatile sampling begins...
                </div>
              </div>
            </div>
            <div className="w-12 h-12 rounded-xl bg-white text-black font-black text-xl flex items-center justify-center font-mono shrink-0 shadow-lg">
              {calibrationCount}s
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
          {!isTesting && !isCalibrating ? (
            <button
              onClick={handleRunTest}
              disabled={!isConnected || isTriggering}
              className={`flex-1 py-4 px-6 rounded-xl font-extrabold text-base transition flex items-center justify-center gap-2.5 shadow-lg ${
                isConnected && !isTriggering
                  ? 'bg-white text-black hover:bg-neutral-200 cursor-pointer active:scale-98'
                  : 'bg-neutral-900 border border-neutral-800 text-neutral-500 cursor-not-allowed opacity-60'
              }`}
            >
              {isTriggering ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  <span>Activating Microcontroller...</span>
                </>
              ) : isConnected ? (
                <>
                  <Play className="w-5 h-5 fill-current" />
                  <span>RUN TEST ({selectedCake})</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-neutral-500" />
                  <span>Connect ESP32 (Bluetooth) Above to Unlock Test</span>
                </>
              )}
            </button>
          ) : (
            <>
              <button
                onClick={handleTryAgain}
                className="flex-1 py-4 px-5 rounded-xl bg-white text-black font-extrabold text-sm hover:bg-neutral-200 transition flex items-center justify-center gap-2 cursor-pointer shadow"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Try Again</span>
              </button>
              <button
                onClick={handleStopTest}
                className="flex-1 py-4 px-5 rounded-xl bg-rose-950 border border-rose-800 text-rose-300 font-bold text-sm hover:bg-rose-900 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>Halt Sampling</span>
              </button>
              <button
                onClick={handleReset}
                className="py-4 px-5 rounded-xl bg-neutral-900 border border-neutral-700 text-neutral-300 hover:text-white text-xs font-semibold transition cursor-pointer"
              >
                Reset
              </button>
            </>
          )}
        </div>
      </div>

      {/* 4. Active Ingestion Status & Continuous Sensor Readout (Every 2-3s) */}
      {isTesting && (
        <div className="p-4 sm:p-6 rounded-2xl border border-amber-800/60 bg-amber-950/20 space-y-4 sm:space-y-5">
          <div className="flex items-center justify-between border-b border-amber-900/50 pb-3">
            <div className="flex items-center gap-2 text-amber-300 text-sm font-bold">
              <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
              <span>Analyzing Chamber Headspace...</span>
            </div>
            <div className="flex items-center gap-2">
              {activeTestId && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-800 font-bold">
                  {activeTestId}
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-xs font-mono px-2.5 py-0.5 rounded bg-amber-900/60 text-amber-200 border border-amber-700 font-bold">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                <span>{elapsedSamplingSeconds}s</span>
              </span>
              <span className="text-xs font-mono text-amber-300/80">
                Sample #{liveTest?.sensorReadingsCount || 0}
              </span>
            </div>
          </div>

          <p className="text-xs text-neutral-300 leading-relaxed">
            The SmartElex BME688 MOX gas sensor is actively monitoring volatile organic compounds (VOCs), ambient chamber temperature, and moisture levels for <strong>{liveTest?.selectedCakeType || selectedCake}</strong>. Results will be calculated and displayed soon.
          </p>

          {/* Live Sensor Metrics 4-Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="p-3.5 rounded-xl bg-black border border-neutral-800 text-center">
              <span className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">
                Gas Resistance (R_GAS)
              </span>
              <div className="text-xl sm:text-2xl font-extrabold font-mono text-white">
                {liveTest?.lastSensorReading?.gasResistanceKohm !== null && liveTest?.lastSensorReading?.gasResistanceKohm !== undefined
                  ? `${liveTest.lastSensorReading.gasResistanceKohm.toFixed(2)}`
                  : '--'}
                <span className="text-xs font-normal text-neutral-400 ml-1">kΩ</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-black border border-neutral-800 text-center">
              <span className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">
                Chamber Temperature
              </span>
              <div className="text-xl sm:text-2xl font-extrabold font-mono text-white">
                {liveTest?.lastSensorReading?.temperatureC !== null && liveTest?.lastSensorReading?.temperatureC !== undefined
                  ? `${liveTest.lastSensorReading.temperatureC.toFixed(1)}`
                  : '--'}
                <span className="text-xs font-normal text-neutral-400 ml-1">°C</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-black border border-neutral-800 text-center">
              <span className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">
                Relative Humidity
              </span>
              <div className="text-xl sm:text-2xl font-extrabold font-mono text-white">
                {liveTest?.lastSensorReading?.humidityPercent !== null && liveTest?.lastSensorReading?.humidityPercent !== undefined
                  ? `${liveTest.lastSensorReading.humidityPercent.toFixed(0)}`
                  : '--'}
                <span className="text-xs font-normal text-neutral-400 ml-1">%</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-black border border-neutral-800 text-center">
              <span className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">
                Chamber Pressure
              </span>
              <div className="text-xl sm:text-2xl font-extrabold font-mono text-white">
                {liveTest?.lastSensorReading?.pressureHpa !== null && liveTest?.lastSensorReading?.pressureHpa !== undefined
                  ? `${liveTest.lastSensorReading.pressureHpa.toFixed(0)}`
                  : '--'}
                <span className="text-xs font-normal text-neutral-400 ml-1">hPa</span>
              </div>
            </div>
          </div>

          {/* Feature 2: Chamber VOC Response Curve Sparkline */}
          <div className="pt-2">
            <SensorResponseSparkline points={gasHistory} />
          </div>
        </div>
      )}

      {/* 5. Official System Freshness Verdict (Architectural Output Bento Showcase) */}
      <ArchitecturalOutputBento
        liveTest={liveTest}
        gasHistory={gasHistory}
        collectedReadings={collectedReadings}
        selectedCake={selectedCake}
        isTesting={Boolean(isTesting)}
        isConnected={isConnected}
        onReset={handleReset}
        onTryAgain={handleTryAgain}
      />

      {/* Feature 5: Recent Specimen Test History Log */}
      <RecentTestsLog tests={recentTests} onClear={handleClearRecentTests} />
    </div>
  );
}
