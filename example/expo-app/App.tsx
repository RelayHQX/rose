import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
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
  const hasLoadedModel = state.models.some((m) => m.loaded);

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

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Rose</Text>
          <Text style={styles.subtitle}>Speech, locally. · On-device TinyASR</Text>
        </View>

        {state.error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{state.error}</Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Live Dictation ({state.selectedLanguage.toUpperCase()})</Text>
            <Text style={styles.badge}>
              {isRecording ? `Recording · ${formatTimer(elapsedSec)}` : state.engineState}
            </Text>
          </View>

          <View style={styles.transcriptBox}>
            {!state.committedText && !state.partialText ? (
              <Text style={styles.placeholder}>
                {hasLoadedModel
                  ? 'Tap Start Dictation and speak naturally...'
                  : 'Download and load a language model below to begin.'}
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
          <Text style={styles.cardTitle}>Language Models</Text>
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

          {state.models.map((m) => (
            <View key={m.id} style={styles.modelRow}>
              <View style={styles.modelMeta}>
                <Text style={styles.modelName}>{m.name}</Text>
                <Text style={styles.modelSub}>
                  {m.languages.join(', ')} · {(m.size / (1024 * 1024)).toFixed(1)} MiB
                </Text>
              </View>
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
  badge: { fontSize: 12, color: '#4b5563', fontWeight: '500' },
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
  modelMeta: { flex: 1, paddingRight: 12 },
  modelName: { fontSize: 15, fontWeight: '600', color: '#111827' },
  modelSub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  modelBtn: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    minWidth: 92,
    alignItems: 'center',
  },
  loadedBtn: { backgroundColor: '#059669' },
  modelBtnText: { color: '#ffffff', fontWeight: '600', fontSize: 13 },
});
