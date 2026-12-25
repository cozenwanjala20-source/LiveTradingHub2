// Capacitor configuration for Android APK/AAB and future iOS deployment.
// Install @capacitor/cli @capacitor/core @capacitor/android @capacitor/ios locally to build native binaries.

const config = {
  appId: 'com.livemarkethub.app',
  appName: 'LiveMarketHub',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#060A12',
    buildOptions: {
      releaseType: 'APK',
    },
  },
  ios: {
    backgroundColor: '#060A12',
    contentInset: 'automatic',
    scheme: 'LiveMarketHub',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#060A12',
      showSpinner: false,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#060A12',
    },
  },
};

export default config;
