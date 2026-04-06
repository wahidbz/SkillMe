export class UIController {
  constructor() {
    this.refs = {
      loadingScreen: document.getElementById('loadingScreen'),
      menuScreen: document.getElementById('menuScreen'),
      gameScreen: document.getElementById('gameScreen'),
      overlay: document.getElementById('overlay'),
      overlayTitle: document.getElementById('overlayTitle'),
      overlayMessage: document.getElementById('overlayMessage'),
      overlayPrimary: document.getElementById('overlayPrimary'),
      overlaySecondary: document.getElementById('overlaySecondary'),
      scoreValue: document.getElementById('scoreValue'),
      coinValue: document.getElementById('coinValue'),
      comboValue: document.getElementById('comboValue'),
      currentBall: document.getElementById('currentBall'),
      nextBall: document.getElementById('nextBall'),
      playerName: document.getElementById('playerName'),
      menuCoins: document.getElementById('menuCoins'),
      menuLevel: document.getElementById('menuLevel'),
      levelLabel: document.getElementById('levelLabel'),
      modeLabel: document.getElementById('modeLabel'),
      leaderboardList: document.getElementById('leaderboardList'),
      dailyStatus: document.getElementById('dailyStatus'),
      toastLayer: document.getElementById('toastLayer'),
      comboBurst: document.getElementById('comboBurst'),
      spinResult: document.getElementById('spinResult')
    };
  }

  hideLoading() {
    this.refs.loadingScreen.classList.add('hidden');
    this.refs.menuScreen.classList.remove('hidden');
  }

  showMenu() {
    this.refs.menuScreen.classList.remove('hidden');
    this.refs.gameScreen.classList.add('hidden');
  }

  showGame() {
    this.refs.menuScreen.classList.add('hidden');
    this.refs.gameScreen.classList.remove('hidden');
  }

  updatePlayer(profile, user) {
    this.refs.playerName.textContent = user.username;
    this.refs.menuCoins.textContent = profile.coins ?? 0;
    this.refs.menuLevel.textContent = profile.level ?? 1;
    this.refs.coinValue.textContent = profile.coins ?? 0;
  }

  updateHUD(state) {
    this.refs.scoreValue.textContent = Math.floor(state.score);
    this.refs.coinValue.textContent = state.coins;
    this.refs.currentBall.textContent = state.currentName;
    this.refs.nextBall.textContent = state.nextName;
    this.refs.comboValue.textContent = `x${state.multiplier.toFixed(1)}`;
    this.refs.levelLabel.textContent = `Level ${state.level}`;
    this.refs.modeLabel.textContent = state.modeLabel;
  }

  renderLeaderboard(board = []) {
    this.refs.leaderboardList.innerHTML = board.length
      ? board
          .map((entry, index) => `<li><span>#${index + 1} ${entry.username}</span><strong>${Math.floor(entry.score)}</strong></li>`)
          .join('')
      : '<li class="muted">No scores yet. Be the first to dominate.</li>';
  }

  showToast(message, kind = '') {
    const toast = document.createElement('div');
    toast.className = `toast ${kind}`.trim();
    toast.textContent = message;
    this.refs.toastLayer.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 280);
    }, 2200);
  }

  showOverlay(title, message, primaryText = 'Resume', secondaryText = 'Menu') {
    this.refs.overlayTitle.textContent = title;
    this.refs.overlayMessage.textContent = message;
    this.refs.overlayPrimary.textContent = primaryText;
    this.refs.overlaySecondary.textContent = secondaryText;
    this.refs.overlay.classList.remove('hidden');
  }

  hideOverlay() {
    this.refs.overlay.classList.add('hidden');
  }

  showCombo(multiplier) {
    const el = this.refs.comboBurst;
    el.textContent = `Combo x${multiplier.toFixed(1)}`;
    el.classList.remove('hidden');
    el.classList.remove('animate');
    void el.offsetWidth;
    el.classList.add('animate');
    setTimeout(() => el.classList.add('hidden'), 650);
  }

  setDailyReady(ready) {
    this.refs.dailyStatus.textContent = ready ? 'Ready' : 'Claimed';
    this.refs.dailyStatus.classList.toggle('claimed', !ready);
  }

  setSpinResult(text) {
    this.refs.spinResult.textContent = text;
  }
}
