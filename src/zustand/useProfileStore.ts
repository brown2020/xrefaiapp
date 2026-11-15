import { create } from "zustand";
import { useAuthStore } from "./useAuthStore";
import toast from "react-hot-toast";
import type { AiModelKey } from "@/ai/models";
import {
  fetchProfileServer,
  updateProfileServer,
  deleteAccountServer,
  recordAiConsentServer,
} from "@/actions/serverProfile";

export interface ProfileType {
  email: string;
  contactEmail: string;
  displayName: string;
  photoUrl: string;
  emailVerified: boolean;
  credits: number;
  openai_api_key: string;
  anthropic_api_key: string;
  xai_api_key: string;
  google_api_key: string;
  selectedAvatar: string;
  selectedTalkingPhoto: string;
  useCredits: boolean;
  text_model: AiModelKey;
  firstName?: string;
  lastName?: string;
  headerUrl?: string;
  aiConsentVersion?: string;
  aiConsentAt?: string;
}

const defaultProfile: ProfileType = {
  email: "",
  contactEmail: "",
  displayName: "",
  photoUrl: "",
  emailVerified: false,
  credits: 1000,
  openai_api_key: "",
  anthropic_api_key: "",
  xai_api_key: "",
  google_api_key: "",
  selectedAvatar: "",
  selectedTalkingPhoto: "",
  useCredits: true,
  text_model: "openai:gpt-6.1-sol",
};

interface ProfileState {
  profile: ProfileType;
  profileLoaded: boolean;
  fetchProfile: () => Promise<void>;
  resetProfile: () => void;
  updateProfile: (newProfile: Partial<ProfileType>) => Promise<void>;
  deleteAccount: () => Promise<void>;
  recordAiConsent: (version: string) => Promise<void>;
}

let profileUpdateQueue: Promise<void> = Promise.resolve();

const useProfileStore = create<ProfileState>((set, get) => ({
  profile: defaultProfile,
  profileLoaded: false,

  fetchProfile: async () => {
    const { uid, authEmail, authDisplayName, authPhotoUrl, authEmailVerified } =
      useAuthStore.getState();
    if (!uid) {
      set({ profile: defaultProfile, profileLoaded: false });
      return;
    }

    try {
      const profile = await fetchProfileServer({
        authEmail,
        authDisplayName,
        authPhotoUrl,
        authEmailVerified,
      });
      // Guard against a stale write: if the signed-in user changed while this
      // request was in flight, discard the result so we never show user A's
      // profile to user B.
      if (useAuthStore.getState().uid !== uid) return;
      set({ profile: profile as ProfileType, profileLoaded: true });
    } catch (error) {
      handleProfileError("fetching or creating profile", error);
    }
  },

  resetProfile: () => {
    set({ profile: defaultProfile, profileLoaded: false });
  },

  updateProfile: async (newProfile: Partial<ProfileType>) => {
    const uid = useAuthStore.getState().uid;
    if (!uid || Object.keys(newProfile).length === 0) return;

    // Capture previous state for genuine rollback on failure.
    const previousProfile = get().profile;
    const optimisticProfile = { ...previousProfile, ...newProfile };
    set({ profile: optimisticProfile });

    const runUpdate = async () => {
      try {
        await updateProfileServer(newProfile);
      } catch (error) {
        // Rollback to the exact previous client state rather than refetching,
        // so in-progress edits in other fields aren't clobbered.
        set({ profile: previousProfile });
        toast.error("Failed to update profile. Changes reverted.");
        handleProfileError("updating profile", error);
        throw error;
      }
    };

    const queuedUpdate = profileUpdateQueue.then(runUpdate, runUpdate);
    profileUpdateQueue = queuedUpdate.catch(() => undefined);

    return queuedUpdate;
  },

  deleteAccount: async () => {
    const uid = useAuthStore.getState().uid;
    if (!uid) return;

    try {
      await deleteAccountServer();
    } catch (error) {
      handleProfileError("deleting account", error);
      throw error;
    }
  },

  recordAiConsent: async (version: string) => {
    const uid = useAuthStore.getState().uid;
    if (!uid) return;

    const consent = await recordAiConsentServer(version);
    if (useAuthStore.getState().uid !== uid) return;
    set((state) => ({ profile: { ...state.profile, ...consent } }));
  },
}));

function handleProfileError(action: string, error: unknown): void {
  const errorMessage =
    error instanceof Error ? error.message : "An unknown error occurred";
  console.error(`Error ${action}:`, errorMessage);
}

export default useProfileStore;
