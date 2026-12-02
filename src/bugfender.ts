import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import {
  LogLevel,
  PrintToConsole,
  format,
  formatLogEntryText,
} from '@bugfender/common';
import type {
  BugfenderFacade,
  DeviceKeyValue,
  LogEntry,
  UserFeedbackResult,
} from '@bugfender/common';
import type { ISDKOptions } from './types/sdk-options';
import type { UserFeedbackOptions } from './user-feedback';
import { DefaultUserFeedbackOptions } from './user-feedback';
import { SDKOptions } from './sdk-options';
import type {
  NetworkHeaders,
  NetworkLoggingRequestObfuscationHandler,
  NetworkLoggingResponseObfuscationHandler,
  NetworkRequestData,
  NetworkResponseData,
} from './network-logging.types';

const OBFUSCATE_REQUEST_EVENT = 'BugfenderObfuscateNetworkRequest';
const OBFUSCATE_RESPONSE_EVENT = 'BugfenderObfuscateNetworkResponse';

const getLinkingError = (): string => {
  const platformMessage = Platform.select({
    ios: "- You have run 'pod install'\n",
    default: '',
  });
  return (
    `The package '@bugfender/rn-bugfender' doesn't seem to be linked. Make sure: \n\n` +
    platformMessage +
    '- You rebuilt the app after installing the package\n' +
    '- You are not using Expo managed workflow\n'
  );
};

const RnBugfender = NativeModules.RnBugfender
  ? NativeModules.RnBugfender
  : new Proxy(
      {},
      {
        get() {
          throw new Error(getLinkingError());
        },
      }
    );

class BugfenderClass implements BugfenderFacade {
  private overrideConsoleMethods =
    new (require('./override-console-methods').OverrideConsoleMethods)(window);
  private printToConsole = new PrintToConsole(global.console);
  private sdkOptions: SDKOptions = new SDKOptions();
  private initialized = false;
  private requestObfuscationHandler: NetworkLoggingRequestObfuscationHandler | null =
    null;
  private responseObfuscationHandler: NetworkLoggingResponseObfuscationHandler | null =
    null;
  private obfuscationListenerInstalled = false;

  public async init(options: ISDKOptions): Promise<void> {
    if (!this.initialized) {
      const validatedOptions = this.sdkOptions.init(options);

      // region before init
      if (typeof options.deviceName !== 'undefined') {
        RnBugfender.overrideDeviceName(options.deviceName);
      }
      if (typeof validatedOptions.apiURL !== 'undefined') {
        RnBugfender.setApiUrl(validatedOptions.apiURL);
      }
      if (typeof validatedOptions.baseURL !== 'undefined') {
        RnBugfender.setBaseUrl(validatedOptions.baseURL);
      }
      // endregion before init

      // region init
      Platform.OS === 'ios'
        ? RnBugfender.activateLogger(validatedOptions.appKey)
        : RnBugfender.init(
            validatedOptions.appKey,
            validatedOptions.printToConsole ?? false
          );

      if (validatedOptions.overrideConsoleMethods) {
        this.overrideConsoleMethods.init();
      }

      this.printToConsole.init(validatedOptions.printToConsole ?? true);
      // endregion init

      // region after init
      if (validatedOptions.enableLogcatLogging) {
        RnBugfender.enableLogcatLogging();
      }
      if (validatedOptions.logUIEvents) {
        RnBugfender.enableUIEventLogging();
      }
      if (validatedOptions.registerErrorHandler) {
        RnBugfender.enableCrashReporting();
      }
      RnBugfender.setMaximumLocalStorageSize(
        validatedOptions.maximumLocalStorageSize
      );
      if (validatedOptions.networkLoggingEnabled) {
        RnBugfender.setNetworkLoggingEnabled(true);
      }
      if (validatedOptions.networkLoggingCaptureBodies) {
        RnBugfender.setNetworkLoggingCaptureBodies(true);
      }
      if (validatedOptions.networkLoggingCaptureErrorResponseBodies) {
        RnBugfender.setNetworkLoggingCaptureErrorResponseBodies(true);
      }
      // endregion after init

      this.initialized = true;
    }
  }

  /**
   * @returns Bugfender dashboard URL for the device
   */
  public getDeviceURL(): Promise<string> {
    return RnBugfender.getDeviceUrl();
  }

  /**
   * @returns Bugfender dashboard URL for the current session
   */
  public getSessionURL(): Promise<string> {
    return RnBugfender.getSessionUrl();
  }

  /**
   * Show a modal which asks for feedback. Once the user closes the modal or sends the feedback
   * the returned promise resolves with the result.
   *
   * ```typescript
   * Bugfender.getUserFeedback().then((result) => {
   *     if (result.isSent) {
   *         // User sent the feedback
   *         // `result.feedbackURL` contains the Bugfender feedback URL
   *     } else {
   *         // User closed the modal without sending the feedback
   *     }
   * });
   * ```
   *
   * @param options Options object to configure modal strings
   * @returns Promise which resolves once the user closes the modal or sends the feedback
   */
  public async getUserFeedback(
    options?: UserFeedbackOptions
  ): Promise<UserFeedbackResult> {
    return new Promise<UserFeedbackResult>((resolve) => {
      options = {
        ...new DefaultUserFeedbackOptions(),
        ...(options ?? {}),
      };

      return RnBugfender.showUserFeedback(
        options.title,
        options.hint,
        options.subjectPlaceholder,
        options.feedbackPlaceholder,
        options.submitLabel,
        options.closeLabel
      ).then(
        (value: string) => {
          resolve({
            isSent: true,
            feedbackURL: value,
          });
        },
        (_: any) => {
          resolve({
            isSent: false,
          });
        }
      );
    });
  }

  public log(...parameters: unknown[]): void {
    this.printToConsole.log(...parameters);

    let message = format([...parameters]);
    RnBugfender.debug('', message);
  }

  public warn(...parameters: unknown[]): void {
    this.printToConsole.warn(...parameters);

    let message = format([...parameters]);
    RnBugfender.warning('', message);
  }

  public error(...parameters: unknown[]): void {
    this.printToConsole.error(...parameters);

    let message = format([...parameters]);
    RnBugfender.error('', message);
  }

  public trace(...parameters: unknown[]): void {
    this.printToConsole.trace(...parameters);

    let message = format([...parameters]);
    RnBugfender.trace('', message);
  }

  public info(...parameters: unknown[]): void {
    this.printToConsole.info(...parameters);

    let message = format([...parameters]);
    RnBugfender.info('', message);
  }

  public fatal(...parameters: unknown[]): void {
    this.printToConsole.error(...parameters);

    let message = format([...parameters]);
    RnBugfender.fatal('', message);
  }

  /**
   * Remove a device associated key-value pair. [Learn more](https://bugfender.com/blog/associated-device-information/).
   *
   * @param key Key identifier
   */
  public removeDeviceKey(key: string): void {
    RnBugfender.removeDeviceKey(key);
    this.printToConsole.info(`Device key "${key}" removed`);
  }

  /**
   * Use this method if you need more control over the data sent while logging. See `ILogEntry` interface reference to see all the accepted properties.
   *
   * @param log Log object that complies with `ILogEntry` interface.
   */
  public sendLog(log: LogEntry): void {
    this.printToConsole.printLog(log);

    RnBugfender.log(
      log.line ?? 0,
      log.method ?? '',
      log.file ?? '',
      log.level ?? LogLevel.Debug,
      log.tag ?? '',
      formatLogEntryText(log.text ?? '')
    );
  }

  /**
   * Send an issue.
   *
   * @param title - Title
   * @param text - Text content
   * @returns Bugfender dashboard URL for the issue.
   */
  public sendIssue(title: string, text: string): Promise<string> {
    this.printToConsole.warn(`Issue: ${title}.\n${text}`);
    return RnBugfender.sendIssue(title, text);
  }

  /**
   * Send a crash report.
   *
   * @param title - Title
   * @param text - Text content
   * @returns Bugfender dashboard URL for the crash.
   */
  public sendCrash(title: string, text: string): Promise<string> {
    this.printToConsole.error(`Crash: ${title}.\n${text}`);
    return RnBugfender.sendCrash(title, text);
  }

  /**
   * Send an user feedback.
   *
   * @param title - Title/Subject
   * @param text - Feedback text
   * @returns Bugfender dashboard URL for the feedback.
   */
  public sendUserFeedback(title: string, text: string): Promise<string> {
    this.printToConsole.info(`User Feedback: ${title}.\n${text}`);
    return RnBugfender.sendUserFeedback(title, text);
  }

  /**
   * Set a device associated key-value pair. [Learn more](https://bugfender.com/blog/associated-device-information/).
   *
   * @param key Key identifier.
   * @param value Value.
   */
  public setDeviceKey(key: string, value: DeviceKeyValue): void {
    this.printToConsole.info(`Device key "${key}" set to "${value}"`);

    if (typeof value === 'boolean') {
      RnBugfender.setDeviceBoolean(key, value);
    } else if (typeof value === 'string') {
      RnBugfender.setDeviceString(key, value);
    } else {
      // typeof value === 'number'
      if (Number.isInteger(value)) {
        RnBugfender.setDeviceInteger(key, value);
      } else {
        RnBugfender.setDeviceFloat(key, value);
      }
    }
  }

  /**
   * Synchronizes all logs and issues with the server once, regardless if this device is enabled or not.
   *
   * Logs and issues are synchronized only once. After that, the logs are again sent according to the enabled flag
   * in the Bugfender Console.
   */
  public forceSendOnce(): void {
    this.printToConsole.info(`Force send once`);
    RnBugfender.forceSendOnce();
  }

  public setForceEnabled(enabled: boolean): void {
    this.printToConsole.info(`Set force enabled set to ${enabled}`);
    RnBugfender.setForceEnabled(enabled);
  }

  /**
   * Override the SDK type reported to Bugfender. Normally set automatically by the native bridge.
   */
  public setSDKType(sdkType: string, version: number): void {
    this.printToConsole.info(`Set SDK type: ${sdkType} version: ${version}`);
    if (typeof RnBugfender.setSDKType === 'function') {
      RnBugfender.setSDKType(sdkType, version);
    }
  }

  /**
   * Enable or disable network request/response capture. Defaults to `false`.
   *
   * Captured entries are sent as logs tagged `bf_network`.
   * On iOS, URLSession traffic (including React Native `fetch`) is captured.
   * On Android, React Native `fetch` is instrumented via OkHttp.
   * On web, this package re-exports `@bugfender/sdk`, which intercepts `fetch` / `XMLHttpRequest`.
   */
  public setNetworkLoggingEnabled(enabled: boolean): void {
    this.printToConsole.info(`Set network logging enabled: ${enabled}`);
    RnBugfender.setNetworkLoggingEnabled(enabled);
  }

  /**
   * Capture request and response bodies (full mode). Defaults to `false`.
   */
  public setNetworkLoggingCaptureBodies(capture: boolean): void {
    this.printToConsole.info(`Set network logging capture bodies: ${capture}`);
    RnBugfender.setNetworkLoggingCaptureBodies(capture);
  }

  /**
   * Capture response bodies only for HTTP status codes >= 400 when full body
   * capture is disabled. Defaults to `false`.
   */
  public setNetworkLoggingCaptureErrorResponseBodies(capture: boolean): void {
    this.printToConsole.info(
      `Set network logging capture error response bodies: ${capture}`
    );
    RnBugfender.setNetworkLoggingCaptureErrorResponseBodies(capture);
  }

  /**
   * Filter which URLs are captured. Patterns support plain substrings and
   * wildcards (for example, `https://*.example.com/*`). Pass `null` for either
   * list to leave that filter unset.
   */
  public setNetworkLoggingURLFilter(
    allowlist: string[] | null,
    denylist: string[] | null
  ): void {
    this.printToConsole.info('Set network logging URL filter');
    RnBugfender.setNetworkLoggingURLFilter(allowlist, denylist);
  }

  /**
   * Limit how many network logs are captured per calendar minute.
   * Pass `null` to disable the limit.
   */
  public setNetworkLoggingMaxRequestsPerMinute(count: number | null): void {
    this.printToConsole.info(
      `Set network logging max requests per minute: ${count}`
    );
    RnBugfender.setNetworkLoggingMaxRequestsPerMinute(
      count == null ? -1 : count
    );
  }

  /**
   * Optional request obfuscation handler applied before a network log is sent.
   * Pass `null` to clear the handler.
   */
  public setNetworkLoggingRequestObfuscationHandler(
    handler: NetworkLoggingRequestObfuscationHandler | null
  ): void {
    this.printToConsole.info('Set network logging request obfuscation handler');
    this.requestObfuscationHandler = handler;
    if (handler) {
      this.ensureObfuscationListener();
    }
    RnBugfender.setNetworkLoggingRequestObfuscationHandlerEnabled(
      handler != null
    );
  }

  /**
   * Optional response obfuscation handler applied before a network log is sent.
   * Pass `null` to clear the handler.
   */
  public setNetworkLoggingResponseObfuscationHandler(
    handler: NetworkLoggingResponseObfuscationHandler | null
  ): void {
    this.printToConsole.info(
      'Set network logging response obfuscation handler'
    );
    this.responseObfuscationHandler = handler;
    if (handler) {
      this.ensureObfuscationListener();
    }
    RnBugfender.setNetworkLoggingResponseObfuscationHandlerEnabled(
      handler != null
    );
  }

  private ensureObfuscationListener(): void {
    if (this.obfuscationListenerInstalled) {
      return;
    }
    this.obfuscationListenerInstalled = true;

    const emitter = new NativeEventEmitter(NativeModules.RnBugfender);
    emitter.addListener(OBFUSCATE_REQUEST_EVENT, (event) => {
      this.handleObfuscateRequest(
        event as Parameters<BugfenderClass['handleObfuscateRequest']>[0]
      );
    });
    emitter.addListener(OBFUSCATE_RESPONSE_EVENT, (event) => {
      this.handleObfuscateResponse(
        event as Parameters<BugfenderClass['handleObfuscateResponse']>[0]
      );
    });
  }

  private handleObfuscateRequest(event: {
    requestId: string;
    url?: string;
    headers?: NetworkHeaders;
    body?: string | null;
  }): void {
    const url = event.url ?? '';
    const headers = event.headers ?? {};
    const body = event.body ?? null;
    let result: NetworkRequestData = { url, headers, body };

    try {
      if (this.requestObfuscationHandler) {
        result = this.requestObfuscationHandler(url, { ...headers }, body);
      }
    } catch {
      result = { url, headers: {}, body: null };
    }

    RnBugfender.completeNetworkObfuscation(event.requestId, result);
  }

  private handleObfuscateResponse(event: {
    requestId: string;
    headers?: NetworkHeaders;
    body?: string | null;
  }): void {
    const headers = event.headers ?? {};
    const body = event.body ?? null;
    let result: NetworkResponseData = { headers, body };

    try {
      if (this.responseObfuscationHandler) {
        result = this.responseObfuscationHandler({ ...headers }, body);
      }
    } catch {
      result = { headers: {}, body: null };
    }

    RnBugfender.completeNetworkObfuscation(event.requestId, result);
  }
}

export { BugfenderClass, RnBugfender };
export type {
  NetworkHeaders,
  NetworkRequestData,
  NetworkResponseData,
  NetworkLoggingRequestObfuscationHandler,
  NetworkLoggingResponseObfuscationHandler,
} from './network-logging.types';
