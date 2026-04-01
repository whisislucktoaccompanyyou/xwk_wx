import { Component, type PropsWithChildren, type ErrorInfo } from 'react'

interface State {
  hasError: boolean
}

class TrtcErrorBoundary extends Component<PropsWithChildren, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[TrtcErrorBoundary] TUICallKit 渲染异常，已隔离:', error, info.componentStack)
  }

  render() {
    if (this.state.hasError) return null
    return this.props.children
  }
}

export default TrtcErrorBoundary
