/**
 * Provides responsive navbar behavior for mobile, tablet, and desktop layouts.
 * Handles region ordering, drawer toggling, and active nav state updates.
 */
export class Navbar {
    /**
     * Creates the navbar controller and caches DOM references used across the component.
     */
    constructor() {
        this.navbar = document.querySelector('.navbar');
        this.navbarContainer = document.querySelector('.navbar__container');
        this.menuWrapper = document.querySelector('.navbar__menu');
        this.menu = document.querySelector('.navbar__menu-toggle');
        this.logoLink = document.querySelector('.navbar__logo');
        this.actions = document.querySelector('.navbar__actions');
        this.navLinkContainer = document.querySelector('.navbar__list');
        this.navOverlay = document.querySelector('.navbar__drawer');
        this.mobileQuery = window.matchMedia('(width <= 430px)');
        this.desktopQuery = window.matchMedia('(width > 1024px)');
        this.modal = document.querySelector('.deals');

        this.isDrawerOpen = false;
        this.pendingModalOpen = false;
    }

    /**
     * Returns the current viewport mode for the navbar.
     * @returns {'mobile' | 'tablet' | 'desktop'} The current device mode.
     */
    get currentDevice() {
        if (this.desktopQuery.matches) return 'desktop';
        return this.mobileQuery.matches ? 'mobile' : 'tablet';
    }

    /**
     * Synchronizes drawer state, ARIA attributes, and browser history.
     * @param {boolean} isOpen - Whether the drawer should be open.
     * @param {Object} [options] - Optional state update flags.
     * @param {boolean} [options.skipHistoryBack=false] - Skips calling history.back() when closing for navigation.
     */
    setDrawerState = (isOpen, { skipHistoryBack = false } = {}) => {
        this.isDrawerOpen = isOpen;

        this.menu.setAttribute('aria-expanded', String(isOpen));
        this.menu.setAttribute(
            'aria-label',
            isOpen ? 'Close menu' : 'Open menu',
        );
        this.navOverlay.classList.toggle('navbar__drawer--active', isOpen);

        if (isOpen) {
            history.pushState({ isDrawerOpen: true }, '');
        } else if (!skipHistoryBack && history.state?.isDrawerOpen) {
            history.back();
        }
    };

    /**
     * Reorders navbar regions based on the active viewport and drawer state.
     */
    adjustRegions = () => {
        const drawerIsClosed = !this.isDrawerOpen;

        if (drawerIsClosed) {
            this.navOverlay.classList.add('navbar__drawer--resizing');
        }

        if (this.currentDevice === 'tablet') {
            this.navbarContainer.insertBefore(this.menuWrapper, this.logoLink);
        } else {
            this.navbarContainer.insertBefore(this.logoLink, this.menuWrapper);
        }

        if (this.currentDevice === 'desktop') {
            this.menuWrapper.appendChild(this.navLinkContainer);

            if (this.isDrawerOpen) {
                this.pendingModalOpen = false;
                this.setDrawerState(false);
            }
        } else {
            this.navOverlay.appendChild(this.navLinkContainer);
        }

        if (this.actions) {
            if (this.currentDevice === 'mobile') {
                this.navOverlay.appendChild(this.actions);
            } else {
                this.navbarContainer.appendChild(this.actions);
            }
        }

        if (drawerIsClosed) {
            this.navOverlay.getBoundingClientRect();

            requestAnimationFrame(() => {
                this.navOverlay.classList.remove('navbar__drawer--resizing');
            });
        }
    };

    /**
     * Closes the mobile/tablet navigation drawer and opens any pending modal after transition.
     */
    closeDrawer = () => {
        if (!this.isDrawerOpen) return;

        if (this.pendingModalOpen) {
            const handleTransitionEnd = (event) => {
                if (
                    event.target !== this.navOverlay ||
                    event.propertyName !== 'transform'
                ) {
                    return;
                }

                this.navOverlay.removeEventListener(
                    'transitionend',
                    handleTransitionEnd,
                );

                if (this.pendingModalOpen) {
                    this.pendingModalOpen = false;
                    if (this.modal && !this.modal.open) {
                        this.modal.showModal();
                    }
                }
            };

            this.navOverlay.addEventListener(
                'transitionend',
                handleTransitionEnd,
            );
        }

        this.setDrawerState(false);
    };

    /**
     * Toggles the mobile/tablet navigation drawer open or closed.
     */
    toggleDrawer = () => {
        if (this.isDrawerOpen) {
            this.closeDrawer();
            return;
        }

        this.pendingModalOpen = false;
        this.setDrawerState(true);
    };

    /**
     * Opens the deals modal directly or after the mobile/tablet drawer finishes closing.
     * @param {MouseEvent} event - The click event.
     */
    openModal = (event) => {
        event.preventDefault();

        if (this.pendingModalOpen) return;

        if (this.isDrawerOpen) {
            this.pendingModalOpen = true;
            this.closeDrawer();
            return;
        }

        if (this.modal && !this.modal.open) {
            this.modal.showModal();
        }
    };

    /**
     * Handles navbar link and logo clicks: opens the deals modal, closes an open drawer, and smooth-scrolls without reloading.
     * Replaces the temporary drawer history entry on hash links so history.back() doesn't undo the scroll.
     * @param {MouseEvent} event - The click event.
     */
    handleLinkClick = (event) => {
        const link = event.target.closest('.navbar__link, .navbar__logo');
        if (!link) return;

        if (link.classList.contains('navbar__link--deals')) {
            this.openModal(event);
            return;
        }

        const href = link.getAttribute('href');
        const prefersReducedMotion = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        ).matches;
        const behavior = prefersReducedMotion ? 'auto' : 'smooth';

        if (href === '#') {
            event.preventDefault();
            if (this.isDrawerOpen) {
                this.setDrawerState(false, { skipHistoryBack: true });
                history.replaceState(
                    null,
                    '',
                    window.location.pathname + window.location.search,
                );
            }
            window.scrollTo({ top: 0, behavior });
            return;
        }

        if (!this.isDrawerOpen) return;

        if (href?.startsWith('#')) {
            event.preventDefault();
            const target = document.getElementById(href.slice(1));

            this.setDrawerState(false, { skipHistoryBack: true });
            history.replaceState(null, '', href);
            target?.scrollIntoView({ behavior, block: 'start' });
            return;
        }

        this.setDrawerState(false, { skipHistoryBack: true });
    };

    /**
     * Binds menu toggle, outside-click dismissal, link handling, and history events for the drawer.
     */
    handleDrawer = () => {
        this.menu.addEventListener('click', this.toggleDrawer);
        this.navbar.addEventListener('click', this.handleLinkClick);

        document.addEventListener('click', (event) => {
            if (this.isDrawerOpen && !this.navbar.contains(event.target)) {
                this.closeDrawer();
            }
        });

        window.addEventListener('popstate', () => {
            if (this.isDrawerOpen) {
                this.closeDrawer();
            }
        });
    };

    /**
     * Initializes responsive behavior and drawer events.
     */
    init = () => {
        if (!this.navbar || !this.navbarContainer) return;

        this.mobileQuery.addEventListener('change', this.adjustRegions);
        this.desktopQuery.addEventListener('change', this.adjustRegions);
        this.adjustRegions();
        this.handleDrawer();
        document.documentElement.classList.add('drawer-ready'); // Keeps the drawer closed when page loads
    };
}
