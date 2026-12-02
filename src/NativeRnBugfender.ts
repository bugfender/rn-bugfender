import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  activateLogger(key: string): void;
  setApiUrl(apiUrl: string): void;
  setBaseUrl(baseUrl: string): void;
  setForceEnabled(enabled: boolean): void;
  overrideDeviceName(deviceName: string): void;
  setMaximumLocalStorageSize(size: number): void;
  getDeviceUrl(): Promise<string>;
  getSessionUrl(): Promise<string>;
  removeDeviceKey(key: string): void;
  enableLogcatLogging(): void;
  enableCrashReporting(): void;
  enableUIEventLogging(): void;
  setDeviceBoolean(deviceKey: string, boolValue: boolean): void;
  setDeviceString(deviceKey: string, stringValue: string): void;
  setDeviceInteger(deviceKey: string, intValue: CodegenTypes.Int32): void;
  setDeviceFloat(deviceKey: string, floatValue: CodegenTypes.Float): void;
  info(tag: string, text: string): void;
  trace(tag: string, text: string): void;
  fatal(tag: string, text: string): void;
  debug(tag: string, text: string): void;
  warning(tag: string, text: string): void;
  error(tag: string, text: string): void;
  log(
    lineNumber: CodegenTypes.Int32,
    method: string,
    file: string,
    logLevel: CodegenTypes.Int32,
    tag: string,
    message: string
  ): void;
  sendIssue(tag: string, text: string): Promise<string>;
  sendCrash(tag: string, text: string): Promise<string>;
  forceSendOnce(): void;
  sendUserFeedback(title: string, text: string): Promise<string>;
  showUserFeedback(title: string, text: string): Promise<string>;
  setNetworkLoggingEnabled(enabled: boolean): void;
  setNetworkLoggingCaptureBodies(capture: boolean): void;
  setNetworkLoggingCaptureErrorResponseBodies(capture: boolean): void;
  setNetworkLoggingURLFilter(
    allowlist: ReadonlyArray<string> | null,
    denylist: ReadonlyArray<string> | null
  ): void;
  setNetworkLoggingMaxRequestsPerMinute(count: CodegenTypes.Int32): void;
  setNetworkLoggingRequestObfuscationHandlerEnabled(enabled: boolean): void;
  setNetworkLoggingResponseObfuscationHandlerEnabled(enabled: boolean): void;
  completeNetworkObfuscation(requestId: string, result: Object): void;
  addListener(eventName: string): void;
  removeListeners(count: CodegenTypes.Int32): void;
}

export default TurboModuleRegistry.get<Spec>('RnBugfender') as Spec | null;
