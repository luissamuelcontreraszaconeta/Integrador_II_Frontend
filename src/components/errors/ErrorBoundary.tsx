import React from 'react';
import { GlobalErrorRecoveryView } from './GlobalErrorRecoveryView';
import { generateClientCorrelationId, sanitizeErrorMessage } from '../../services/errorBus';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  scope?: 'root' | 'module';
  resetKey?: string;
  onNavigate?: (path: string) => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  correlationId: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      correlationId: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: sanitizeErrorMessage(error?.message),
      correlationId: generateClientCorrelationId('ui'),
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(
      `[ExporTrace ErrorBoundary:${this.props.scope || 'module'}] [${this.state.correlationId}]`,
      sanitizeErrorMessage(error?.message),
      info?.componentStack ? '(component stack captured internally)' : ''
    );
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && this.props.resetKey && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '', correlationId: '' });
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '', correlationId: '' });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <GlobalErrorRecoveryView
          scope={this.props.scope || 'module'}
          isRenderCrash
          errorCode="FRONTEND_RENDER_CRASH"
          correlationId={this.state.correlationId}
          message={this.state.errorMessage}
          onRetry={this.handleReset}
          onNavigate={
            this.props.onNavigate
              ? (path) => {
                  this.handleReset();
                  this.props.onNavigate!(path);
                }
              : undefined
          }
        />
      );
    }

    return this.props.children;
  }
}
