import { UnlockedDeals } from '@/script/components/unlocked-deals';
import { Wheel } from '@/script/components/wheel';

const DEALS_STORAGE_KEY = 'travlog_special_deals';

/**
 * Manages the special deals spin-wheel modal, availed coupon persistence, and unlocked deals view.
 */
export class Modal {
    /**
     * Caches modal DOM references and initializes Wheel and UnlockedDeals controllers.
     */
    constructor() {
        this.openLink = document.querySelector('.navbar__link--deals');
        this.modal = document.querySelector('.deals');
        this.closeButton = document.querySelector('.deals__close');
        this.heading = document.querySelector('.deals__heading');
        this.desc = document.querySelector('.deals__desc');
        this.winSection = document.querySelector('.deals__win');
        this.winName = document.querySelector('.deals__win-name');
        this.winDuration = document.querySelector('.deals__win-duration');
        this.winCode = document.querySelector('.deals__win-code');
        this.toggleButtonText = document.querySelector('.deals__button-text');

        this.dealsUrl =
            'https://gist.githubusercontent.com/ameer-wajid-ali/1f29ebee4295cede36f8d74b45e576df/raw/122966c9a123861249f173911d8d93a76dc06d7a/';
        this.deals = [];

        this.winTimeout = null;
        this.copyTimeout = null;
        this.activeCopyButton = null;
        this.isUnlockedView = false;
        this.hasFetched = false;

        this.unlockedDeals = new UnlockedDeals();
        this.wheel = new Wheel({
            getAvailableDeals: this.getAvailableDeals,
            onSpinStart: () => {
                this.hideWinDetails();
                this.modal.classList.add('deals--spinning');
                this.closeButton.disabled = true;
            },
            onSpinEnd: () => {
                this.modal.classList.remove('deals--spinning');
                this.closeButton.disabled = false;
            },
            onWin: (deal) => {
                const expiresAt = this.unlockedDeals.availDeal(deal);
                this.updateWinDetails(deal, expiresAt);
            },
        });
    }

    /**
     * Returns cached deals from localStorage.
     * @returns {Array<Object>}
     */
    getCachedDeals = () => {
        try {
            const raw = localStorage.getItem(DEALS_STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    };

    /**
     * Fetches deals from the remote API and updates the local cache.
     * @returns {Promise<Array<Object>>}
     */
    fetchDealsFromApi = () => {
        return fetch(this.dealsUrl)
            .then((response) => {
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                return response.json();
            })
            .then((data) => {
                if (Array.isArray(data) && data.length > 0) {
                    this.deals = data;
                    try {
                        localStorage.setItem(
                            DEALS_STORAGE_KEY,
                            JSON.stringify(data),
                        );
                    } catch {
                        localStorage.removeItem(DEALS_STORAGE_KEY);
                    }
                }
                return this.deals;
            })
            .catch(() => this.deals);
    };

    /**
     * Returns non-availed deals from the loaded pool.
     * @returns {Array<Object>}
     */
    getAvailableDeals = () => {
        const availedCodes = new Set(
            this.unlockedDeals
                .getActiveAvailed()
                .map((entry) => entry.promoCode),
        );
        return this.deals.filter((deal) => !availedCodes.has(deal.promoCode));
    };

    /**
     * Updates the unlocked count, wheel slices and spin prompt text.
     */
    renderWheel = () => {
        this.unlockedDeals.updateCount();
        this.wheel.renderPrizes(this.getAvailableDeals());

        if (!this.isUnlockedView && this.desc) {
            this.desc.textContent =
                this.deals.length === 0
                    ? 'Unable to load deals. Please try again.'
                    : 'Tap the center of the wheel to spin';
        }
    };

    /**
     * Loads deals from memory, localStorage cache, or the remote API.
     * @returns {Promise<Array<Object>>}
     */
    loadDeals = () => {
        if (this.deals.length === 0) {
            const cached = this.getCachedDeals();
            if (cached.length > 0) {
                this.deals = cached;
            }
        } // Checking cache before calling API

        if (this.deals.length > 0) {
            this.renderWheel();
            this.wheel.setLoading(false);
        }

        if (this.hasFetched) {
            return Promise.resolve(this.deals);
        } // Fetch only once per session

        if (this.deals.length === 0) {
            this.wheel.setLoading(true);
        }

        return this.fetchDealsFromApi()
            .then((deals) => {
                if (deals.length > 0) {
                    this.hasFetched = true;
                }

                if (!this.wheel.isSpinning()) {
                    this.renderWheel();
                }
            })
            .finally(() => {
                this.wheel.setLoading(false);
            });
    };

    /**
     * Hides the win banner and clears its auto-hide timer.
     */
    hideWinDetails = () => {
        clearTimeout(this.winTimeout);
        this.winTimeout = null;
        this.resetCopyIndicator();
        this.winSection?.classList.remove('deals__win--visible');
    };

    /**
     * Displays the winning deal details and auto-hides them after 5 seconds.
     * @param {Object} deal
     * @param {number|null} expiresAt
     */
    updateWinDetails = (deal, expiresAt) => {
        if (!deal) return;

        clearTimeout(this.winTimeout);

        if (this.winName) {
            this.winName.textContent = deal.label;
        }
        if (this.winDuration) {
            this.winDuration.textContent =
                this.unlockedDeals.formatRemainingDuration(expiresAt);
        }
        if (this.winCode) {
            this.winCode.textContent = deal.promoCode;
        }

        this.winSection?.classList.add('deals__win--visible');
        this.winTimeout = setTimeout(() => {
            this.hideWinDetails();
            this.renderWheel();
        }, 5000);
    };

    /**
     * Switches between the Spin & Win and Unlocked Deals views.
     * @param {boolean} isUnlocked
     */
    setUnlockedView = (isUnlocked) => {
        this.isUnlockedView = isUnlocked;
        this.modal?.classList.toggle('deals--unlocked', isUnlocked);

        if (this.heading) {
            this.heading.textContent = isUnlocked
                ? 'Unlocked Deals'
                : 'Spin & Win!';
        }
        if (this.desc) {
            this.desc.textContent = isUnlocked
                ? 'All the deals you’ve unlocked yet!'
                : 'Tap the center of the wheel to spin';
        }
        if (this.toggleButtonText) {
            this.toggleButtonText.textContent = isUnlocked
                ? 'Go Back'
                : 'View All Unlocked Deals';
        }

        this.resetCopyIndicator();

        if (isUnlocked) {
            this.hideWinDetails();
            this.unlockedDeals.render();
        } else {
            this.renderWheel();
        }
    };

    /**
     * Restores the active copy button back to its default icon.
     */
    resetCopyIndicator = () => {
        clearTimeout(this.copyTimeout);
        this.copyTimeout = null;
        if (!this.activeCopyButton) return;

        this.activeCopyButton.classList.remove('deals__win-copy--copied');
        this.activeCopyButton.setAttribute('aria-label', 'Copy promo code');
        this.activeCopyButton = null;
    };

    /**
     * Copies the promo code to clipboard and shows temporary checkmark feedback.
     * @param {MouseEvent} event
     */
    handleCopy = (event) => {
        const copyButton = event.target.closest('.deals__win-copy');
        if (!copyButton || copyButton.disabled) return;

        const code = copyButton
            .closest('.deals__win-coupon')
            ?.querySelector('.deals__win-code')
            ?.textContent?.trim();
        if (!code) return;

        navigator.clipboard
            ?.writeText(code)
            .then(() => {
                this.resetCopyIndicator();
                this.activeCopyButton = copyButton;
                copyButton.classList.add('deals__win-copy--copied');
                copyButton.setAttribute('aria-label', 'Copied');
                this.copyTimeout = setTimeout(() => {
                    this.resetCopyIndicator();
                }, 1500);
            })
            .catch(() => {});
    };

    /**
     * Toggles the unlocked deals view when the footer button is clicked.
     * @param {MouseEvent} event
     */
    handleToggleView = (event) => {
        const button = event.target.closest('.deals__button');
        if (!button || this.wheel.isSpinning()) return;

        this.setUnlockedView(!this.isUnlockedView);
    };

    /**
     * Prevents closing the dialog via Escape while spinning.
     * @param {Event} event
     */
    handleCancel = (event) => {
        if (this.wheel.isSpinning()) {
            event.preventDefault();
        }
    };

    /**
     * Resets wheel rotation, timers, and UI state when the modal closes.
     */
    resetModal = () => {
        if (this.isUnlockedView) {
            this.setUnlockedView(false);
        }
        this.hideWinDetails();
        this.wheel.reset();

        this.modal.classList.remove('deals--spinning');
        this.closeButton.disabled = false;
    };

    /**
     * Attaches modal event listeners and initializes the unlocked deals count.
     */
    init = () => {
        if (!this.modal) return;

        this.unlockedDeals.updateCount();
        this.openLink?.addEventListener('click', this.loadDeals);

        this.modal.addEventListener('click', (event) => {
            this.wheel.handleSpin(event);
            this.handleCopy(event);
            this.handleToggleView(event);
        });

        this.modal.addEventListener('cancel', this.handleCancel);
        this.modal.addEventListener('close', this.resetModal);
    };
}
