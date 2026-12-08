import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

function formatReadableError(rawMessage: string): string {
  try {
    const parsed = JSON.parse(rawMessage) as { error?: string; operationType?: string };
    if (parsed && typeof parsed.error === 'string') {
      if (parsed.error.toLowerCase().includes('permission')) {
        return 'Tài khoản hiện tại không có quyền thực hiện thao tác này trên cơ sở dữ liệu.';
      }
      return parsed.error;
    }
  } catch {
    // Plain error string
  }
  return rawMessage || 'Đã có lỗi xảy ra khi tải dữ liệu.';
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: formatReadableError(error.message),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application error caught by boundary:', error.message, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FDF9F0] text-[#43302E] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#43302E]/25 rounded-[6px] p-6 space-y-4 text-center">
            <div className="w-11 h-11 mx-auto rounded-[4px] bg-[#FFF1B5] border border-[#43302E]/20 flex items-center justify-center text-[#43302E]">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-extrabold text-[#43302E]">
              Có sự cố hiển thị dữ liệu
            </h2>
            <p className="text-sm text-[#755E5B] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="h-10 px-4 bg-[#43302E] text-white hover:bg-[#2E201F] rounded-[4px] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Tải lại trang</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
