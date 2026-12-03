const AVAILED_STORAGE_KEY = 'travlog_availed_deals';
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEFAULT_VALIDITY_DAYS = 7;

/**
 * Manages availed coupons, TTL expiration, and list rendering.
 */
export class UnlockedDeals {
    /**
     * Caches DOM references for the unlocked deals list, card template, and badge indicator.
     */
    constructor() {
        this.unlockedList = document.querySelector('.deals__unlocked');
        this.winPrizeTemplate = document.querySelector('.deals__win-prize');
        this.unlockedIndicator = document.querySelector(
            '.deals__button-indicator',
        );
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
     * Updates the unlocked deals badge with the unique active deal count.
     */
    updateCount = () => {
        if (!this.unlockedIndicator) return;
        const uniqueActive = new Set(
            this.getActiveAvailed().map((entry) => entry.promoCode),
        );
        this.unlockedIndicator.textContent = String(uniqueActive.size);
    };

    /**
     * Records a won deal with its expiration timestamp in localStorage.
     * @param {Object} deal
     * @returns {number|null}
     */
    availDeal = (deal) => {
        if (!deal) return null;

        const now = Date.now();
        const validityDays =
            typeof deal.validFor === 'number' &&
            Number.isFinite(deal.validFor) &&
            deal.validFor > 0
                ? deal.validFor
                : DEFAULT_VALIDITY_DAYS;
        const expiresAt = now + validityDays * MS_PER_DAY;

        const availed = [
            ...this.getAvailedDeals(),
            { ...deal, availedAt: now, expiresAt },
        ];

        try {
            localStorage.setItem(AVAILED_STORAGE_KEY, JSON.stringify(availed));
        } catch {
            localStorage.removeItem(AVAILED_STORAGE_KEY);
        }

        this.updateCount();
        return expiresAt;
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
    render = () => {
        if (!this.unlockedList) return;

        const availed = this.getAvailedDeals();
        this.unlockedList.replaceChildren();
        if (availed.length === 0) return;

        const cards = [...availed]
            .reverse()
            .map((deal) => this.createCouponCard(deal));
        this.unlockedList.append(...cards);
    };
}
