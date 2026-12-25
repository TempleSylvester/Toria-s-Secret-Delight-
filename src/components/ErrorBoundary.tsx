import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Something unexpected happened while loading this view.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FFFAFC] dark:bg-[#16050D] px-6 py-12">
          <div className="max-w-md w-full rounded-2xl border border-[#6E0B35]/15 dark:border-[#F6CFE0]/20 bg-white dark:bg-[#220915] p-8 text-center">
            <h1 className="font-display text-2xl font-bold text-[#3D041E] dark:text-[#FCEEF4]">
              Unable to load this page
            </h1>
            <p className="mt-3 text-sm text-[#5C3144] dark:text-[#E5C6D4]">
              {this.state.message.startsWith('{')
                ? 'A database permission or connection issue occurred. Please reload or sign in again.'
                : this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-5 py-2.5 rounded-full bg-[#C80B60] text-white text-sm font-semibold hover:bg-[#A6084F] transition-colors"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
