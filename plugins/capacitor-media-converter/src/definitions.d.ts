import type { PluginListenerHandle } from '@capacitor/core';
export interface PickedMedia { uri: string; name: string; size: number; }
export interface ConvertOptions { uri: string; mode: 'mp3' | 'mp4' | 'compress'; quality?: '480' | '720' | '1080'; compression?: 'small' | 'balanced' | 'high'; }
export interface ConvertResult { uri: string; name: string; size: number; }
export interface ConversionProgress { percent: number; elapsedMs: number; speed: number; }
export interface MediaConverterPlugin {
  pickVideo(): Promise<PickedMedia>;
  convert(options: ConvertOptions): Promise<ConvertResult>;
  cancel(): Promise<void>;
  addListener(eventName: 'conversionProgress', listenerFunc: (progress: ConversionProgress) => void): Promise<PluginListenerHandle>;
}
