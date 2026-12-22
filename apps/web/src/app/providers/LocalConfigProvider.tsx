import React, {
  useRef,
  useContext,
  useCallback,
  PropsWithChildren,
  useEffect,
  useState,
} from 'react';
import {
  AI_DEFAULTS,
  DEFAULT_AI_PROVIDER,
} from '../../features/ai-chat/constants/defaults';
import {
  DEFAULT_TERMINOLOGY_LANGUAGE,
  DEFAULT_TERMINOLOGY_LOOKUP_MODE,
  DEFAULT_TERMINOLOGY_PROFILE,
  DEFAULT_TERMINOLOGY_REMOTE_ENABLED,
} from '../../features/terminology/terminologySettings';
import {
  TerminologyLanguage,
  TerminologyLookupMode,
  TerminologyProfile,
} from '@mere/domain';

interface LocalConfig {
  use_encrypted_database: boolean;
  developer_mode_enabled?: boolean;
  experimental_features_enabled?: boolean;
  experimental__use_openai_rag?: boolean;
  experimental__openai_api_key?: string;
  experimental__ai_provider?: 'openai' | 'ollama';
  experimental__ollama_endpoint?: string;
  experimental__ollama_model?: string;
  experimental__ollama_embedding_model?: string;
  experimental__ollama_rerank_model?: string;
  experimental__openmed_enabled?: boolean;
  experimental__openmed_endpoint?: string;
  experimental__openmed_deidentify_cloud_ai?: boolean;
  terminology_profile?: TerminologyProfile;
  terminology_lookup_mode?: TerminologyLookupMode;
  terminology_language?: TerminologyLanguage;
  terminology_remote_enabled?: boolean;
  medication_interactions_enabled?: boolean;
  /** Send medication names to RxNav (US) to recognise more of them. */
  medication_name_lookup_enabled?: boolean;
  /** Desktop side nav shown as icons only. Ignored below `md`. */
  side_nav_collapsed?: boolean;
  /**
   * How teeth are numbered on screen and read from the add-record form:
   * Universal (US) or FDI (most other countries, Canada included). Unset
   * means "follow the browser's region".
   */
  tooth_numbering?: 'universal' | 'fdi';
  /** Where the CBCT viewer (CBCTer) is served; unset means the public one. */
  cbct_viewer_url?: string;
  medication_interactions_provider?: 'ddinter';
}

const defaultLocalConfig: LocalConfig = {
  use_encrypted_database: false,
  developer_mode_enabled: false,
  experimental_features_enabled: false,
  experimental__use_openai_rag: false,
  experimental__openai_api_key: '',
  experimental__ai_provider: DEFAULT_AI_PROVIDER,
  experimental__ollama_endpoint: AI_DEFAULTS.OLLAMA.ENDPOINT,
  experimental__ollama_model: AI_DEFAULTS.OLLAMA.MODEL,
  experimental__ollama_embedding_model: AI_DEFAULTS.OLLAMA.EMBEDDING_MODEL,
  experimental__ollama_rerank_model: AI_DEFAULTS.OLLAMA.RERANK_MODEL,
  experimental__openmed_enabled: false,
  experimental__openmed_endpoint: 'http://localhost:8080',
  experimental__openmed_deidentify_cloud_ai: true,
  terminology_profile: DEFAULT_TERMINOLOGY_PROFILE,
  terminology_lookup_mode: DEFAULT_TERMINOLOGY_LOOKUP_MODE,
  terminology_language: DEFAULT_TERMINOLOGY_LANGUAGE,
  terminology_remote_enabled: DEFAULT_TERMINOLOGY_REMOTE_ENABLED,
  medication_interactions_enabled: false,
  medication_name_lookup_enabled: false,
  medication_interactions_provider: 'ddinter',
  side_nav_collapsed: false,
};

function getLocalConfig(): LocalConfig {
  try {
    const raw = localStorage.getItem('config');
    if (!raw) return defaultLocalConfig;
    const parsed = JSON.parse(raw) as Partial<LocalConfig>;
    return { ...defaultLocalConfig, ...parsed };
  } catch {
    // If there's an error parsing, reset to defaults
    localStorage.removeItem('config');
    return defaultLocalConfig;
  }
}

type LocalConfigProviderProps = PropsWithChildren<unknown>;

const LocalConfigContext = React.createContext<LocalConfig>(defaultLocalConfig);
const UpdateLocalConfigContext = React.createContext<
  (config: Partial<LocalConfig>) => void
>(() => undefined);

/**
 * Helper function that allows you to get a value from the local config
 * Does not update when the config changes
 * @param key
 * @returns
 */
export const getLocalConfigValue = (key: keyof LocalConfig) => {
  const config = getLocalConfig();
  return config[key];
};

export function LocalConfigProvider(props: LocalConfigProviderProps) {
  const [config, setConfig] = useState<LocalConfig | undefined>(undefined),
    hasRun = useRef(false);

  const updateLocalConfig = useCallback((config: Partial<LocalConfig>) => {
    const currentConfig = getLocalConfig();
    const newConfig = { ...currentConfig, ...config };
    localStorage.setItem('config', JSON.stringify(newConfig));
    setConfig(newConfig);
  }, []);

  useEffect(() => {
    if (!hasRun.current) {
      hasRun.current = true;
      const config = getLocalConfig();
      setConfig(config);
    }
  }, []);

  if (config) {
    return (
      <LocalConfigContext.Provider value={config}>
        <UpdateLocalConfigContext.Provider value={updateLocalConfig}>
          {props.children}
        </UpdateLocalConfigContext.Provider>
      </LocalConfigContext.Provider>
    );
  }

  return null;
}

export function useLocalConfig() {
  const context = useContext(LocalConfigContext);
  return context;
}

export function useUpdateLocalConfig() {
  const context = useContext(UpdateLocalConfigContext);
  return context;
}
