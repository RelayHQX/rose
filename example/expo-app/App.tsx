import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as DocumentPicker from 'expo-document-picker';
import { RoseDemoController, type RoseControllerSnapshot } from './src/roseController';

export default function App() {
  const controller = useMemo(() => new RoseDemoController(), []);
  const [state, setState] = useState<RoseControllerSnapshot>(() => controller.getSnapshot());
  const [busyModelId, setBusyModelId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const unsub = controller.subscribe(setState);
    controller.init().catch((err) => {
      console.warn('Rose init failed:', err);
    });
    return () => {
      unsub();
      controller.dispose().catch(() => {});
    };
  }, [controller]);

  useEffect(() => {
    if (state.engineState !== 'recording') {
      setElapsedSec(0);
      return;
    }
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [state.engineState]);

  const isRecording = state.engineState === 'recording';
  const loadedModel = state.models.find((m) => m.loaded);
  const hasLoadedModel = Boolean(loadedModel);

  const filteredModels = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return state.models;
    return state.models.filter(
      (m) =>
        m.id.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.languages.some((l) => l.toLowerCase().includes(q))
    );
  }, [state.models, search]);

  const handleModelPress = async (modelId: string, installed: boolean) => {
    setBusyModelId(modelId);
    try {
      if (installed) {
        await controller.loadModel(modelId);
      } else {
        await controller.downloadAndLoad(modelId);
      }
    } catch (err) {
      console.warn(err);
    } finally {
      setBusyModelId(null);
    }
  };

  const handleImportModel = async (modelId: string) => {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ['*/*'],
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets?.[0]?.uri) return;
    setBusyModelId(modelId);
    try {
      await controller.importLocalModel(modelId, picked.assets[0].uri);
    } catch (err) {
      console.warn(err);
    } finally {
      setBusyModelId(null);
    }
  };

  const handlePickAudioFile = async () => {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ['audio/*'],
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets?.[0]?.uri) return;
    await controller.transcribeFile(picked.assets[0].uri);
  };

  const formatTimer = (secs: number) => {
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const formatSize = (bytes: number, compressedBytes?: number) => {
    const effective = bytes > 0 ? bytes : compressedBytes ?? 0;
    return `${(effective / (1024 * 1024)).toFixed(1)} MiB`;
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Rose</Text>
          <Text style={styles.subtitle}>
            Speech, locally. · {state.models.length} TinyASR model packs
          </Text>
        </View>

        {state.error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{state.error}</Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Live Dictation ({state.selectedLanguage})</Text>
            <Text style={styles.badge}>
              {isRecording ? `Recording · ${formatTimer(elapsedSec)}` : state.engineState}
            </Text>
          </View>

          {loadedModel && loadedModel.languages.length > 1 ? (
            <View style={styles.langChips}>
              {loadedModel.languages.map((lang) => (
                <TouchableOpacity
                  key={lang}
                  style={[
                    styles.langChip,
                    state.selectedLanguage === lang && styles.langChipActive,
                  ]}
                  onPress={() => controller.setLanguage(lang)}
                >
                  <Text
                    style={[
                      styles.langChipText,
                      state.selectedLanguage === lang && styles.langChipTextActive,
                    ]}
                  >
                    {lang}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          <View style={styles.transcriptBox}>
            {!state.committedText && !state.partialText ? (
              <Text style={styles.placeholder}>
                {hasLoadedModel
                  ? 'Tap Start Dictation and speak naturally...'
                  : 'Download once (saved on device) or import a local .tzf model below.'}
              </Text>
            ) : (
              <Text style={styles.transcriptText}>
                <Text style={styles.committedText}>{state.committedText}</Text>
                {state.committedText && state.partialText ? ' ' : ''}
                <Text style={styles.partialText}>{state.partialText}</Text>
              </Text>
            )}
          </View>

          <View style={styles.controlsRow}>
            {!isRecording ? (
              <TouchableOpacity
                style={[styles.primaryBtn, !hasLoadedModel && styles.disabledBtn]}
                disabled={!hasLoadedModel || state.engineState === 'transcribing_file'}
                onPress={() => controller.startDictation()}
              >
                <Text style={styles.primaryBtnText}>Start Dictation</Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity
                  style={styles.stopBtn}
                  onPress={() => controller.stopDictation()}
                >
                  <Text style={styles.primaryBtnText}>Stop & Finalize</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={() => controller.cancelDictation()}
                >
                  <Text style={styles.secondaryBtnText}>Cancel</Text>
                </TouchableOpacity>
              </>
            )}

            <TouchableOpacity
              style={[styles.secondaryBtn, (!hasLoadedModel || isRecording) && styles.disabledBtn]}
              disabled={!hasLoadedModel || isRecording}
              onPress={handlePickAudioFile}
            >
              <Text style={styles.secondaryBtnText}>Transcribe File</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>On-Device Model Store</Text>
          <Text style={styles.hintText}>
            Models download once, verify SHA-256, and stay saved on your device for offline loading.
          </Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Search language or model (e.g. en, bn, hi, fr, ar, ja)..."
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
          />

          {state.downloadProgress ? (
            <View style={styles.progressBox}>
              <Text style={styles.progressText}>
                {state.downloadProgress.modelId}: {state.downloadProgress.stage}{' '}
                {state.downloadProgress.progress >= 0
                  ? `(${Math.round(state.downloadProgress.progress * 100)}%)`
                  : ''}
              </Text>
            </View>
          ) : null}

          {filteredModels.map((m) => (
            <View key={m.id} style={styles.modelRow}>
              <View style={styles.modelMeta}>
                <Text style={styles.modelName}>{m.name}</Text>
                <Text style={styles.modelSub}>
                  {m.languages.join(', ')} · {formatSize(m.size, m.compressedSize)}
                  {m.installed ? ' · Saved on device' : ''}
                </Text>
              </View>
              <View style={styles.modelActions}>
                <TouchableOpacity
                  style={[styles.modelBtn, m.loaded && styles.loadedBtn]}
                  disabled={busyModelId !== null || isRecording}
                  onPress={() => handleModelPress(m.id, m.installed)}
                >
                  {busyModelId === m.id ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Text style={styles.modelBtnText}>
                      {m.loaded ? 'Loaded' : m.installed ? 'Load' : 'Download'}
                    </Text>
                  )}
                </TouchableOpacity>
                {m.installed ? (
                  <TouchableOpacity
                    style={styles.iconBtn}
                    disabled={busyModelId !== null || isRecording}
                    onPress={() => controller.deleteModel(m.id)}
                  >
                    <Text style={styles.iconBtnText}>Del</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={styles.iconBtn}
                    disabled={busyModelId !== null || isRecording}
                    onPress={() => handleImportModel(m.id)}
                  >
                    <Text style={styles.iconBtnText}>Import</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f6f7f9' },
  container: { padding: 16, gap: 16 },
  header: { paddingTop: 8 },
  title: { fontSize: 28, fontWeight: '700', color: '#111827' },
  subtitle: { fontSize: 14, color: '#6b7280', marginTop: 2 },
  errorBanner: { backgroundColor: '#fee2e2', borderRadius: 10, padding: 12 },
  errorText: { color: '#991b1b', fontSize: 13 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    gap: 12,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '600', color: '#111827' },
  hintText: { fontSize: 12, color: '#6b7280' },
  badge: { fontSize: 12, color: '#4b5563', fontWeight: '500' },
  langChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  langChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#f3f4f6',
  },
  langChipActive: { backgroundColor: '#111827' },
  langChipText: { fontSize: 12, color: '#374151', fontWeight: '500' },
  langChipTextActive: { color: '#ffffff' },
  transcriptBox: {
    minHeight: 140,
    backgroundColor: '#f9fafb',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  placeholder: { color: '#9ca3af', fontSize: 15 },
  transcriptText: { fontSize: 16, lineHeight: 24 },
  committedText: { color: '#111827' },
  partialText: { color: '#4f46e5', fontStyle: 'italic' },
  controlsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryBtn: { backgroundColor: '#111827', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 },
  stopBtn: { backgroundColor: '#dc2626', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 },
  primaryBtnText: { color: '#ffffff', fontWeight: '600', fontSize: 14 },
  secondaryBtn: { backgroundColor: '#e5e7eb', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8 },
  secondaryBtnText: { color: '#111827', fontWeight: '600', fontSize: 14 },
  disabledBtn: { opacity: 0.5 },
  searchInput: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    backgroundColor: '#f9fafb',
  },
  progressBox: { backgroundColor: '#eef2ff', padding: 10, borderRadius: 8 },
  progressText: { color: '#3730a3', fontSize: 13 },
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
  },
  modelMeta: { flex: 1, paddingRight: 8 },
  modelName: { fontSize: 14, fontWeight: '600', color: '#111827' },
  modelSub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  modelActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  modelBtn: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    minWidth: 84,
    alignItems: 'center',
  },
  loadedBtn: { backgroundColor: '#059669' },
  modelBtnText: { color: '#ffffff', fontWeight: '600', fontSize: 13 },
  iconBtn: {
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  iconBtnText: { color: '#374151', fontWeight: '600', fontSize: 12 },
});
