import { animate } from 'motion';

/**
 * Manages the spin-wheel DOM, slice rendering, rotation animation, and winner detection.
 */
export class Wheel {
    /**
     * Caches wheel DOM elements and stores modal lifecycle callbacks.
     * @param {Object} options
     * @param {() => Array<Object>} options.getAvailableDeals
     * @param {() => void} options.onSpinStart
     * @param {() => void} options.onSpinEnd
     * @param {(deal: Object) => void} options.onWin
     */
    constructor({ getAvailableDeals, onSpinStart, onSpinEnd, onWin }) {
        this.getAvailableDeals = getAvailableDeals;
        this.onSpinStart = onSpinStart;
        this.onSpinEnd = onSpinEnd;
        this.onWin = onWin;

        this.wheelContainer = document.querySelector('.deals__wheel');
        this.pointer = document.querySelector('.deals__wheel-pointer');
        this.wheel = document.querySelector('.deals__wheel-spinner--loaded');
        this.spinButton = document.querySelector('.deals__wheel-center');
        this.prizeElements = Array.from(
            document.querySelectorAll('.deals__wheel-prize'),
        );

        this.wheelDeals = [];
        this.spinAnimation = null;
        this.lastWonIndex = null;
        this.currentRotation = Number(this.wheel?.dataset.rotation) || 0;
    }

    /**
     * Returns whether a spin animation is currently in progress.
     * @returns {boolean}
     */
    isSpinning = () => Boolean(this.spinAnimation);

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
     * Populates the wheel slices with random non-availed deals or "No offers".
     * @param {Array<Object>} availableDeals
     */
    renderPrizes = (availableDeals) => {
        this.lastWonIndex = null;
        if (this.prizeElements.length === 0) return;

        this.wheelDeals = this.pickRandomDeals(
            availableDeals,
            this.prizeElements.length,
        );

        if (this.spinButton) {
            this.spinButton.disabled = this.wheelDeals.length === 0;
        }

        this.prizeElements.forEach((_, index) => {
            this.setSliceDeal(index, this.wheelDeals[index]);
        });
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
                    this.onSpinStart?.();
                },
                onComplete: () => {
                    this.spinAnimation = null;
                    this.onSpinEnd?.();

                    const winnerEl = this.getWinner();
                    if (!winnerEl) return;

                    const { dealIndex } = winnerEl.dataset;
                    const deal =
                        dealIndex !== undefined
                            ? this.wheelDeals[Number(dealIndex)]
                            : null;
                    if (!deal) return;

                    this.lastWonIndex = Number(dealIndex);
                    this.onWin?.(deal);

                    if (
                        this.spinButton &&
                        this.getAvailableDeals().length === 0
                    ) {
                        this.spinButton.disabled = true;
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
     * Stops any active animation and resets wheel rotation and pointer color.
     */
    reset = () => {
        this.lastWonIndex = null;
        this.spinAnimation?.stop();
        this.spinAnimation = null;

        this.currentRotation = 0;
        this.wheel.dataset.rotation = '0';
        this.pointer.style.backgroundColor = '';

        animate(this.wheel, { rotate: 0 }, { duration: 0 });
    };
}
