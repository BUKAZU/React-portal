import React, { ErrorInfo } from 'react';
import { reportError } from '../_lib/sentry';

interface Props {
  children: React.ReactNode;
  /**
   * What the children show, such as the object code. A new value gives them
   * another try after a crash; children that work are not mounted again.
   */
  resetKey?: string;
}

type State = {
  hasError: boolean;
};

class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    // Update state so the next render will show the fallback UI.
    return { hasError: true };
  }
  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error(error, errorInfo);
    reportError(error);
  }
  componentDidUpdate(prevProps: Props, prevState: State) {
    // Only an error from before this update: one that the new value caused
    // itself would come straight back.
    if (prevState.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }
  render() {
    if (this.state.hasError) {
      // You can render any custom fallback UI
      return <h1>Something went wrong.</h1>;
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
