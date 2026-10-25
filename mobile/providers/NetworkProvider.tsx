import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";
import * as Network from "expo-network";

type NetworkState = { online: boolean; checkedAt: Date | null };
const Context = createContext<NetworkState>({ online: true, checkedAt: null });

export function NetworkProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<NetworkState>({ online: true, checkedAt: null });
  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      const value = await Network.getNetworkStateAsync();
      if (mounted) setState({ online: value.isConnected !== false && value.isInternetReachable !== false, checkedAt: new Date() });
    };
    void refresh();
    const subscription = Network.addNetworkStateListener((value) => {
      setState({ online: value.isConnected !== false && value.isInternetReachable !== false, checkedAt: new Date() });
    });
    return () => { mounted = false; subscription.remove(); };
  }, []);
  return <Context.Provider value={useMemo(() => state, [state])}>{children}</Context.Provider>;
}

export const useNetwork = () => useContext(Context);
