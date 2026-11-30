import { animate } from 'motion';

const DEALS_STORAGE_KEY = 'travlog_special_deals';
const AVAILED_STORAGE_KEY = 'travlog_availed_deals';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Manages the special deals spin-wheel modal, availed coupon persistence, and unlocked deals view.
 */
export class Modal {
    /**
     * Caches modal DOM references and initializes spin/storage state.
     */
    constructor() {
        this.openLink = document.querySelector('.navbar__link--deals');
        this.modal = document.querySelector('.deals');
        this.closeButton = document.querySelector('.deals__close');
        this.heading = document.querySelector('.deals__heading');
        this.desc = document.querySelector('.deals__desc');
        this.wheelContainer = document.querySelector('.deals__wheel');
        this.pointer = document.querySelector('.deals__wheel-pointer');
        this.wheel = document.querySelector('.deals__wheel-spinner--loaded');
        this.spinButton = document.querySelector('.deals__wheel-center');
        this.prizeElements = Array.from(
            document.querySelectorAll('.deals__wheel-prize'),
        );
        this.winSection = document.querySelector('.deals__win');
        this.winPrizeTemplate = document.querySelector('.deals__win-prize');
        this.winName = document.querySelector('.deals__win-name');
        this.winDuration = document.querySelector('.deals__win-duration');
        this.winCode = document.querySelector('.deals__win-code');
        this.unlockedList = document.querySelector('.deals__unlocked');
        this.toggleButtonText = document.querySelector('.deals__button-text');
        this.unlockedIndicator = document.querySelector(
            '.deals__button-indicator',
        );

        this.dealsUrl =
            'https://gist.githubusercontent.com/ameer-wajid-ali/1f29ebee4295cede36f8d74b45e576df/raw/122966c9a123861249f173911d8d93a76dc06d7a/';
        this.deals = [];
        this.wheelDeals = [];

        this.spinAnimation = null;
        this.winTimeout = null;
        this.copyTimeout = null;
        this.activeCopyButton = null;
        this.isUnlockedView = false;
        this.lastWonIndex = null;
        this.currentRotation = Number(this.wheel?.dataset.rotation) || 0;
    }

    /**
     * Returns all availed deals from localStorage.
     * @returns {Array<Object>}
     */
    getAvailedDeals = () => {
        try {
            const raw = localStorage.getItem(AVAILED_STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    };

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
     * Picks up to `count` random deals using Fisher-Yates shuffle.
     * @param {Array<Object>} deals
     * @param {number} [count=4]
     * @returns {Array<Object>}
     */
    pickRandomDeals = (deals, count = 4) => {
        const shuffled = [...deals];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled.slice(0, count);
    }; // Fisher-Yates Shuffle algorithm

    /**
     * Toggles the loading state on the wheel container.
     * @param {boolean} isLoading
     */
    setLoading = (isLoading) => {
        this.wheelContainer?.classList.toggle(
            'deals__wheel--loading',
            isLoading,
        );
    };

    /**
     * Updates a single wheel slice's label and deal index.
     * @param {number} index
     * @param {Object|undefined} deal
     */
    setSliceDeal = (index, deal) => {
        const prizeEl = this.prizeElements[index];
        const labelEl = prizeEl?.querySelector('span');
        if (!labelEl) return;

        if (deal) {
            labelEl.textContent = deal.label;
            prizeEl.dataset.dealIndex = String(index);
        } else {
            labelEl.textContent = 'No offers';
            delete prizeEl.dataset.dealIndex;
        }
    };

    /**
     * Formats the remaining validity duration for display.
     * @param {number|null} expiresAt
     * @returns {string}
     */
    formatRemainingDuration = (expiresAt) => {
        if (expiresAt == null) return 'No expiration';

        const remainingDays = Math.max(
            0,
            Math.ceil((expiresAt - Date.now()) / MS_PER_DAY),
        );
        return `Expires in ${remainingDays}d`;
    };

    /**
     * Returns non-expired availed deals.
     * @returns {Array<Object>}
     */
    getActiveAvailed = () => {
        const now = Date.now();
        return this.getAvailedDeals().filter(
            (entry) => entry.expiresAt == null || entry.expiresAt > now,
        );
    };

    /**
     * Returns non-availed deals from the loaded pool.
     * @returns {Array<Object>}
     */
    getAvailableDeals = () => {
        const availedCodes = new Set(
            this.getActiveAvailed().map((entry) => entry.promoCode),
        );
        return this.deals.filter((deal) => !availedCodes.has(deal.promoCode));
    };

    /**
     * Updates the unlocked deals badge with the unique active deal count.
     */
    updateUnlockedCount = () => {
        if (!this.unlockedIndicator) return;
        const uniqueActive = new Set(
            this.getActiveAvailed().map((entry) => entry.promoCode),
        );
        this.unlockedIndicator.textContent = String(uniqueActive.size);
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
     * Hides the win banner and clears its auto-hide timer.
     */
    hideWinDetails = () => {
        clearTimeout(this.winTimeout);
        this.winTimeout = null;
        this.resetCopyIndicator();
        this.winSection?.classList.remove('deals__win--visible');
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
     * Records a won deal with its expiration timestamp in localStorage.
     * @param {Object} deal
     * @returns {number|null}
     */
    availDeal = (deal) => {
        if (!deal) return null;

        const now = Date.now();
        const expiresAt =
            typeof deal.validFor === 'number'
                ? now + deal.validFor * MS_PER_DAY
                : null;
        const availed = [
            ...this.getAvailedDeals(),
            { ...deal, availedAt: now, expiresAt },
        ];

        try {
            localStorage.setItem(AVAILED_STORAGE_KEY, JSON.stringify(availed));
        } catch {
            localStorage.removeItem(AVAILED_STORAGE_KEY);
        }

        this.updateUnlockedCount();
        return expiresAt;
    };

    /**
     * Returns the prize slice element currently under the pointer.
     * @returns {HTMLElement|null}
     */
    getWinner = () => {
        if (!this.pointer) return null;

        const rect = this.pointer.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const probeY = rect.bottom + 16;

        for (const offsetX of [0, 6, -6]) {
            const elements = document.elementsFromPoint(
                centerX + offsetX,
                probeY,
            );
            const prize = elements
                .map((el) => el.closest('.deals__wheel-prize'))
                .find(Boolean);

            if (prize) return prize;
        }

        return null;
    };

    /**
     * Clones the coupon card template and populates it for an availed deal.
     * @param {Object} deal
     * @returns {HTMLElement}
     */
    createCouponCard = (deal) => {
        const isExpired =
            deal.expiresAt != null && deal.expiresAt <= Date.now();
        const card = this.winPrizeTemplate.cloneNode(true);

        card.classList.toggle('deals__win-prize--expired', isExpired);
        card.querySelector('.deals__win-name').textContent = deal.label;
        card.querySelector('.deals__win-duration').textContent = isExpired
            ? 'Deal expired'
            : this.formatRemainingDuration(deal.expiresAt);
        card.querySelector('.deals__win-code').textContent = deal.promoCode;

        const copyBtn = card.querySelector('.deals__win-copy');
        copyBtn.disabled = isExpired;
        copyBtn.classList.remove('deals__win-copy--copied');

        return card;
    };

    /**
     * Renders all availed deals into the unlocked list.
     */
    renderUnlockedDeals = () => {
        if (!this.unlockedList) return;

        const availed = this.getAvailedDeals();
        this.unlockedList.replaceChildren();
        if (availed.length === 0) return;

        const cards = [...availed]
            .reverse()
            .map((deal) => this.createCouponCard(deal));
        this.unlockedList.append(...cards);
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
                this.formatRemainingDuration(expiresAt);
        }
        if (this.winCode) {
            this.winCode.textContent = deal.promoCode;
        }

        this.winSection?.classList.add('deals__win--visible');
        this.winTimeout = setTimeout(() => {
            this.hideWinDetails();
            this.renderWheelPrizes();
        }, 5000);
    };

    /**
     * Populates the wheel slices with random non-availed deals or "No offers".
     */
    renderWheelPrizes = () => {
        this.updateUnlockedCount();
        this.lastWonIndex = null;
        if (this.prizeElements.length === 0) return;

        this.wheelDeals = this.pickRandomDeals(
            this.getAvailableDeals(),
            this.prizeElements.length,
        );

        if (this.spinButton) {
            this.spinButton.disabled = this.wheelDeals.length === 0;
        }

        if (!this.isUnlockedView && this.desc) {
            this.desc.textContent =
                this.deals.length === 0
                    ? 'Unable to load deals. Please try again.'
                    : 'Tap the center of the wheel to spin';
        }

        this.prizeElements.forEach((_, index) => {
            this.setSliceDeal(index, this.wheelDeals[index]);
        });
    };

    /**
     * Loads deals from memory, localStorage cache, or the remote API.
     * @returns {Promise<Array<Object>>}
     */
    loadDeals = () => {
        if (this.deals.length > 0) {
            this.renderWheelPrizes();
            this.setLoading(false);
            return this.fetchDealsFromApi();
        } // Adds deals to localStorage in bg if deals are already loaded.

        const cached = this.getCachedDeals();

        if (cached.length > 0) {
            this.deals = cached;
            this.renderWheelPrizes();
            this.setLoading(false);
            return this.fetchDealsFromApi();
        }

        this.setLoading(true);
        return this.fetchDealsFromApi()
            .then(() => {
                this.renderWheelPrizes();
            })
            .finally(() => {
                this.setLoading(false);
            });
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
            this.renderUnlockedDeals();
        } else {
            this.renderWheelPrizes();
        }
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
        if (!button || this.spinAnimation) return;

        this.setUnlockedView(!this.isUnlockedView);
    };

    /**
     * Prevents closing the dialog via Escape while spinning.
     * @param {Event} event
     */
    handleCancel = (event) => {
        if (this.spinAnimation) {
            event.preventDefault();
        }
    };

    /**
     * Spins the wheel and awards the landed prize on completion.
     * @param {MouseEvent} event
     */
    handleSpin = (event) => {
        const spinButton = event.target.closest('.deals__wheel-center');
        if (!spinButton || this.spinAnimation) return;

        if (this.lastWonIndex !== null) {
            const wheelCodes = new Set(
                this.wheelDeals.filter(Boolean).map((deal) => deal.promoCode),
            );
            const [replacement] = this.pickRandomDeals(
                this.getAvailableDeals().filter(
                    (deal) => !wheelCodes.has(deal.promoCode),
                ),
                1,
            );
            this.wheelDeals[this.lastWonIndex] = replacement;
            this.setSliceDeal(this.lastWonIndex, replacement);
            this.lastWonIndex = null;
        }

        if (!this.wheelDeals.some(Boolean)) return;

        const randomRotation = Math.floor(Math.random() * 360);
        let finalRotation = this.currentRotation + 360 * 2.5 + randomRotation;

        const remainder = finalRotation % 90;
        if (remainder < 6 || remainder > 84) {
            finalRotation += 8;
        } // Accounts for grid gaps

        this.currentRotation = finalRotation;
        this.wheel.dataset.rotation = String(finalRotation);

        this.spinAnimation = animate(
            this.wheel,
            { rotate: finalRotation },
            {
                mass: 1.25,
                duration: 4,
                ease: 'easeInOut',
                onPlay: () => {
                    this.hideWinDetails();
                    this.modal.classList.add('deals--spinning');
                    this.closeButton.disabled = true;
                },
                onComplete: () => {
                    this.modal.classList.remove('deals--spinning');
                    this.closeButton.disabled = false;
                    this.spinAnimation = null;

                    const winnerEl = this.getWinner();
                    if (winnerEl) {
                        const { dealIndex } = winnerEl.dataset;
                        const deal =
                            dealIndex !== undefined
                                ? this.wheelDeals[Number(dealIndex)]
                                : null;
                        if (deal) {
                            this.lastWonIndex = Number(dealIndex);
                            const expiresAt = this.availDeal(deal);
                            this.updateWinDetails(deal, expiresAt);
                            if (
                                this.spinButton &&
                                this.getAvailableDeals().length === 0
                            ) {
                                this.spinButton.disabled = true;
                            }
                        }
                    }
                },
                onUpdate: () => {
                    const winnerEl = this.getWinner();
                    if (winnerEl) {
                        this.pointer.style.backgroundColor =
                            getComputedStyle(winnerEl).backgroundColor;
                    }
                },
            },
        );
    };

    /**
     * Resets wheel rotation, timers, and UI state when the modal closes.
     */
    resetModal = () => {
        if (this.isUnlockedView) {
            this.setUnlockedView(false);
        }
        this.hideWinDetails();
        this.lastWonIndex = null;
        this.spinAnimation?.stop();
        this.spinAnimation = null;

        this.currentRotation = 0;
        this.wheel.dataset.rotation = '0';
        this.pointer.style.backgroundColor = '';

        animate(this.wheel, { rotate: 0 }, { duration: 0 });

        this.modal.classList.remove('deals--spinning');
        this.closeButton.disabled = false;
    };

    /**
     * Attaches modal event listeners and initializes the unlocked deals count.
     */
    init = () => {
        if (!this.modal) return;

        this.updateUnlockedCount();
        this.openLink?.addEventListener('click', this.loadDeals);

        this.modal.addEventListener('click', (event) => {
            this.handleSpin(event);
            this.handleCopy(event);
            this.handleToggleView(event);
        });

        this.modal.addEventListener('cancel', this.handleCancel);
        this.modal.addEventListener('close', this.resetModal);
    };
}
