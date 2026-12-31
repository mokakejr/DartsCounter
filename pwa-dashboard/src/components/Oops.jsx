import { Component } from 'react';

/** Une page qui plante ne laisse plus un écran vide. */
export default class Oops extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="page page--oops">
        <h1>Raté</h1>
        <p>Cette page n&apos;a pas pu s&apos;ouvrir.</p>
        <button type="button" className="go" onClick={() => window.location.reload()}>Recharger</button>
      </main>
    );
  }
}
