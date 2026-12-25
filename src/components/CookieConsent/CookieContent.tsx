import { useEffect, useState } from "react";
import "./CookieConsent.css";

type CookiePreferences = {
  necessary: boolean;
  analytics: boolean;
  marketing: boolean;
  preferences: boolean;
};

const STORAGE_KEY = "livetradinghub_cookie_consent";

const defaultPreferences: CookiePreferences = {
  necessary: true,
  analytics: false,
  marketing: false,
  preferences: false,
};

function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const [settings, setSettings] = useState(false);

  const [preferences, setPreferences] =
    useState<CookiePreferences>(defaultPreferences);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (saved) {
      try {
        const parsed = JSON.parse(saved);

        if (
          parsed.version === 1 &&
          parsed.preferences?.necessary === true
        ) {
          setPreferences(parsed.preferences);
          return;
        }
      } catch {
        localStorage.removeItem(STORAGE_KEY);
      }
    }

    setVisible(true);
  }, []);

  const saveConsent = (selected: CookiePreferences) => {
    const consentRecord = {
      version: 1,
      preferences: {
        ...selected,
        necessary: true,
      },
      updatedAt: new Date().toISOString(),
    };

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(consentRecord)
    );

    setPreferences(consentRecord.preferences);
    setVisible(false);
    setSettings(false);

    window.dispatchEvent(
      new CustomEvent("cookieConsentChanged", {
        detail: consentRecord.preferences,
      })
    );
  };

  const updatePreference = (
    key: keyof CookiePreferences,
    value: boolean
  ) => {
    setPreferences((previous) => ({
      ...previous,
      [key]: value,
      necessary: true,
    }));
  };

  const rejectOptional = () => {
    saveConsent(defaultPreferences);
  };

  if (!visible) {
    return (
      <button
        className="cookie-settings-trigger"
        onClick={() => {
          setVisible(true);
          setSettings(true);
        }}
      >
        Cookie Settings
      </button>
    );
  }

  return (
    <div className="cookie-overlay">
      <div
        className="cookie-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cookie-title"
      >
        <div className="cookie-icon">🍪</div>

        <h2 id="cookie-title">
          Your Privacy Matters
        </h2>

        <p className="cookie-description">
          LiveTradingHub uses cookies to keep the
          platform secure, remember your preferences
          and improve your experience.
          You can manage your cookie preferences below.
        </p>

        {settings && (
          <div className="cookie-options">
            <div className="cookie-option">
              <div>
                <strong>Essential Cookies</strong>
                <small>
                  Required for security and website functionality.
                </small>
              </div>
              <span className="always-on">Always on</span>
            </div>

            {(
              [
                ["analytics", "Analytics Cookies",
                  "Help us understand website usage."],
                ["preferences", "Preference Cookies",
                  "Remember your settings and choices."],
                ["marketing", "Marketing Cookies",
                  "Help measure advertising effectiveness."],
              ] as const
            ).map(([key, title, description]) => (
              <div className="cookie-option" key={key}>
                <div>
                  <strong>{title}</strong>
                  <small>{description}</small>
                </div>

                <input
                  type="checkbox"
                  checked={preferences[key]}
                  onChange={(e) =>
                    updatePreference(key, e.target.checked)
                  }
                  aria-label={`Enable ${title}`}
                />
              </div>
            ))}
          </div>
        )}

        <div className="cookie-actions">
          {!settings ? (
            <>
              <button
                className="cookie-accept"
                onClick={() =>
                  saveConsent({
                    necessary: true,
                    analytics: true,
                    marketing: true,
                    preferences: true,
                  })
                }
              >
                Accept All
              </button>

              <button
                className="cookie-reject"
                onClick={rejectOptional}
              >
                Reject Optional
              </button>

              <button
                className="cookie-customize"
                onClick={() => setSettings(true)}
              >
                Customize
              </button>
            </>
          ) : (
            <>
              <button
                className="cookie-accept"
                onClick={() => saveConsent(preferences)}
              >
                Save Preferences
              </button>

              <button
                className="cookie-reject"
                onClick={rejectOptional}
              >
                Reject Optional
              </button>
            </>
          )}
        </div>

        <div className="cookie-links">
          <a href="/privacy-policy">Privacy Policy</a>
          <a href="/cookie-policy">Cookie Policy</a>
        </div>
      </div>
    </div>
  );
}

export default CookieConsent;