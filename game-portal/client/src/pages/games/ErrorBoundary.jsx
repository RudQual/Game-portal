import React from 'react';

/** Shows a message instead of a blank page if something inside it crashes (e.g. no 3D support). */
class ErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <p role="alert">{this.props.message}</p> : this.props.children;
  }
}

export default ErrorBoundary;
