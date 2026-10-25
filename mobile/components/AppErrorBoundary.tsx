import { Component, type ErrorInfo, type PropsWithChildren } from "react";
import { StatusView, PrimaryButton, Screen } from "./ui";
import { devLog } from "@/lib/errors";

type State = { error: Error | null };
export class AppErrorBoundary extends Component<PropsWithChildren, State> {
  state: State = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { devLog(`error boundary: ${info.componentStack ?? ""}`, error); }
  render() {
    if (!this.state.error) return this.props.children;
    return <Screen scroll={false}><StatusView title="Beklenmeyen bir hata oluştu" message="Uygulamayı güvenle yeniden deneyebilirsiniz." action={<PrimaryButton title="Tekrar dene" onPress={() => this.setState({ error: null })} />} /></Screen>;
  }
}
