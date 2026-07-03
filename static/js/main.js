// ==========================================================================
// BigQuery Release Notes Tracker - Client Logic
// ==========================================================================

document.addEventListener('DOMContentLoaded', () => {
    // State management
    let allReleaseNotes = [];
    let activeCategory = 'all';
    let searchQuery = '';
    const TCO_LINK_LENGTH = 23; // Twitter/X link character cost

    // DOM Elements
    const themeToggleBtn = document.getElementById('theme-toggle');
    const refreshBtn = document.getElementById('refresh-btn');
    const refreshIcon = document.getElementById('refresh-icon');
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search');
    const filterContainer = document.getElementById('filter-container');
    const resultsCountText = document.getElementById('results-count');
    const lastUpdatedTimeText = document.getElementById('last-updated-time');
    const notesTimeline = document.getElementById('notes-timeline');
    
    // Modal Elements
    const tweetModal = document.getElementById('tweet-modal');
    const closeModalBtn = document.getElementById('close-modal');
    const cancelTweetBtn = document.getElementById('cancel-tweet-btn');
    const sendTweetBtn = document.getElementById('send-tweet-btn');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charRingProgress = document.getElementById('char-ring-progress');
    const charCountLabel = document.getElementById('char-count');
    
    // Toast Element
    const toast = document.getElementById('toast');
    const toastMessage = document.getElementById('toast-message');

    // ==========================================================================
    // Theme Management
    // ==========================================================================
    const initTheme = () => {
        const savedTheme = localStorage.getItem('theme') || 'dark';
        if (savedTheme === 'light') {
            document.body.classList.add('light-theme');
        } else {
            document.body.classList.remove('light-theme');
        }
    };

    themeToggleBtn.addEventListener('click', () => {
        document.body.classList.toggle('light-theme');
        const currentTheme = document.body.classList.contains('light-theme') ? 'light' : 'dark';
        localStorage.setItem('theme', currentTheme);
    });

    // ==========================================================================
    // Fetch and Load Feed
    // ==========================================================================
    const fetchReleaseNotes = async () => {
        showLoadingState();
        refreshBtn.disabled = true;
        refreshIcon.classList.add('spinning');
        
        try {
            const response = await fetch('/api/notes');
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const data = await response.json();
            
            if (data.status === 'success') {
                allReleaseNotes = data.entries;
                renderReleaseNotes();
                updateLastUpdatedTimestamp();
            } else {
                showErrorState(data.message || 'Failed to parse RSS feed data.');
            }
        } catch (error) {
            console.error('Fetch error:', error);
            showErrorState(`Unable to fetch release notes: ${error.message}. Please check your connection.`);
        } finally {
            refreshBtn.disabled = false;
            refreshIcon.classList.remove('spinning');
        }
    };

    // Show Skeleton Loader
    const showLoadingState = () => {
        resultsCountText.textContent = 'Fetching updates...';
        notesTimeline.innerHTML = `
            <div class="skeleton-date-group">
                <div class="skeleton-line skeleton-date-header"></div>
                <div class="skeleton-card">
                    <div class="skeleton-header">
                        <div class="skeleton-line skeleton-badge"></div>
                        <div class="skeleton-line skeleton-share"></div>
                    </div>
                    <div class="skeleton-line skeleton-text-1"></div>
                    <div class="skeleton-line skeleton-text-2"></div>
                    <div class="skeleton-line skeleton-text-3"></div>
                    <div class="skeleton-footer"></div>
                </div>
            </div>
            <div class="skeleton-date-group">
                <div class="skeleton-line skeleton-date-header"></div>
                <div class="skeleton-card">
                    <div class="skeleton-header">
                        <div class="skeleton-line skeleton-badge"></div>
                        <div class="skeleton-line skeleton-share"></div>
                    </div>
                    <div class="skeleton-line skeleton-text-1"></div>
                    <div class="skeleton-line skeleton-text-2"></div>
                    <div class="skeleton-footer"></div>
                </div>
            </div>
        `;
    };

    // Render Error Message in Timeline
    const showErrorState = (msg) => {
        resultsCountText.textContent = 'Error loading feed';
        notesTimeline.innerHTML = `
            <div class="empty-state" style="border-color: var(--color-deprecated);">
                <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="var(--color-deprecated)" stroke-width="2">
                    <circle cx="12" cy="12" r="10"/>
                    <line x1="12" y1="8" x2="12" y2="12"/>
                    <line x1="12" y1="16" x2="12.01" y2="16"/>
                </svg>
                <h3 style="color: var(--color-deprecated);">Failed to retrieve release notes</h3>
                <p>${msg}</p>
                <button id="retry-btn" class="btn btn-secondary" style="margin-top: 16px;">
                    Try Again
                </button>
            </div>
        `;
        document.getElementById('retry-btn')?.addEventListener('click', fetchReleaseNotes);
    };

    const updateLastUpdatedTimestamp = () => {
        const now = new Date();
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const seconds = String(now.getSeconds()).padStart(2, '0');
        lastUpdatedTimeText.textContent = `Last synced: ${hours}:${minutes}:${seconds}`;
    };

    // ==========================================================================
    // Render and Filter System
    // ==========================================================================
    const renderReleaseNotes = () => {
        if (!allReleaseNotes || allReleaseNotes.length === 0) {
            renderEmptyState('No release notes available.');
            return;
        }

        notesTimeline.innerHTML = '';
        let totalRenderedUpdates = 0;

        allReleaseNotes.forEach(entry => {
            // Filter updates inside this specific entry (date group)
            const filteredUpdates = entry.updates.filter(update => {
                // Category filter
                let cat = update.category.toLowerCase();
                if (cat === 'update') cat = 'announcement';
                const matchesCategory = (activeCategory === 'all' || cat === activeCategory);
                
                // Search filter
                const searchLower = searchQuery.toLowerCase();
                const matchesSearch = !searchQuery || 
                                      update.category.toLowerCase().includes(searchLower) ||
                                      update.description.toLowerCase().includes(searchLower) ||
                                      entry.title.toLowerCase().includes(searchLower);
                
                return matchesCategory && matchesSearch;
            });

            // Only display date header if it contains matches
            if (filteredUpdates.length > 0) {
                totalRenderedUpdates += filteredUpdates.length;

                const dateGroup = document.createElement('div');
                dateGroup.className = 'date-group';
                
                const dateHeader = document.createElement('div');
                dateHeader.className = 'date-header';
                dateHeader.textContent = entry.title;
                dateGroup.appendChild(dateHeader);

                filteredUpdates.forEach(update => {
                    const card = createReleaseCard(entry, update);
                    dateGroup.appendChild(card);
                });

                notesTimeline.appendChild(dateGroup);
            }
        });

        // Update total counter
        if (totalRenderedUpdates === 0) {
            renderEmptyState('No updates match your search or filter criteria.');
        } else {
            resultsCountText.textContent = `Showing ${totalRenderedUpdates} update${totalRenderedUpdates === 1 ? '' : 's'}`;
        }
    };

    // Helper to create individual Card Element
    const createReleaseCard = (entry, update) => {
        const card = document.createElement('div');
        card.className = 'release-card';
        
        let catClass = update.category.toLowerCase();
        if (catClass === 'update') catClass = 'announcement';
        
        card.innerHTML = `
            <div class="card-header">
                <span class="badge badge-${catClass}">${update.category}</span>
                ${entry.link ? `
                    <a href="${entry.link}" target="_blank" rel="noopener" class="entry-link" title="View original documentation">
                        Google Cloud Docs
                        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/>
                        </svg>
                    </a>
                ` : ''}
            </div>
            <div class="card-content">
                ${update.description}
            </div>
            <div class="card-actions">
                <button class="action-btn btn-copy" title="Copy detail description to clipboard">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                    </svg>
                    <span>Copy</span>
                </button>
                <button class="action-btn btn-tweet-action" title="Compose Tweet for this update">
                    <svg viewBox="0 0 24 24" width="14" height="14" class="x-logo">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" fill="currentColor"/>
                    </svg>
                    <span>Tweet</span>
                </button>
            </div>
        `;

        // Event listeners for card buttons
        card.querySelector('.btn-copy').addEventListener('click', () => {
            const cleanText = stripHtml(update.description);
            const copyContent = `BigQuery Release Note - [${update.category}] (${entry.title}):\n${cleanText}\n\nRead more: ${entry.link}`;
            copyToClipboard(copyContent, 'Copied update text to clipboard!');
        });

        card.querySelector('.btn-tweet-action').addEventListener('click', () => {
            openTweetModal(entry, update);
        });

        return card;
    };

    const renderEmptyState = (message) => {
        notesTimeline.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5">
                    <circle cx="11" cy="11" r="8"/>
                    <line x1="21" y1="21" x2="16.65" y2="16.65"/>
                </svg>
                <h3>No updates found</h3>
                <p>${message}</p>
            </div>
        `;
    };

    // ==========================================================================
    // Interactive Event Listeners (Search & Filters)
    // ==========================================================================
    
    // Refresh click
    refreshBtn.addEventListener('click', fetchReleaseNotes);

    // Search input typing
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        if (searchQuery) {
            clearSearchBtn.style.display = 'block';
        } else {
            clearSearchBtn.style.display = 'none';
        }
        renderReleaseNotes();
    });

    // Clear Search
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        searchInput.focus();
        renderReleaseNotes();
    });

    // Category Filters Clicking
    filterContainer.addEventListener('click', (e) => {
        const pill = e.target.closest('.filter-pill');
        if (!pill) return;

        // Toggle Active Classes
        filterContainer.querySelectorAll('.filter-pill').forEach(btn => {
            btn.classList.remove('active');
        });
        pill.classList.add('active');

        activeCategory = pill.dataset.category;
        renderReleaseNotes();
    });

    // ==========================================================================
    // Clipboard Copy & Toast notification
    // ==========================================================================
    const copyToClipboard = (text, successMsg) => {
        navigator.clipboard.writeText(text).then(() => {
            showToast(successMsg);
        }).catch(err => {
            console.error('Clipboard copy failed:', err);
            // Fallback selection method if navigator fails
            const textArea = document.createElement("textarea");
            textArea.value = text;
            document.body.appendChild(textArea);
            textArea.select();
            try {
                document.execCommand('copy');
                showToast(successMsg);
            } catch (err) {
                showToast('Failed to copy to clipboard.');
            }
            document.body.removeChild(textArea);
        });
    };

    const showToast = (message) => {
        toastMessage.textContent = message;
        toast.classList.add('show');
        setTimeout(() => {
            toast.classList.remove('show');
        }, 2500);
    };

    // Utility: HTML stripper for text content extraction
    const stripHtml = (html) => {
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = html;
        
        // Remove links display format but keep URL or anchor text cleanly
        // BigQuery feeds links look like: <a href="http://docs...">Connected Sheets</a>
        // We want to just capture the text, formatting inside is cleaned.
        return tempDiv.textContent || tempDiv.innerText || "";
    };

    // ==========================================================================
    // Tweet Modal Controller
    // ==========================================================================
    const calculateTweetLength = (text) => {
        // Twitter counts any URL as exactly 23 characters (T.CO shortener rule)
        const urlRegex = /https?:\/\/[^\s]+/g;
        const textWithPlaceholderUrls = text.replace(urlRegex, 'x'.repeat(TCO_LINK_LENGTH));
        return textWithPlaceholderUrls.length;
    };

    const updateTweetCharacterCount = () => {
        const text = tweetTextarea.value;
        const length = calculateTweetLength(text);
        const limit = 280;
        const remaining = limit - length;

        charCountLabel.textContent = remaining;
        
        // Circular progress ring updates
        const radius = 11;
        const circumference = 2 * Math.PI * radius; // ~69.11
        
        // Calculate offset
        const percentage = Math.min(length / limit, 1);
        const offset = circumference - (percentage * circumference);
        charRingProgress.style.strokeDashoffset = offset;

        // Visual alerts if nearing limit
        if (remaining <= 0) {
            charRingProgress.style.stroke = '#ef4444'; // Red
            charCountLabel.style.color = '#ef4444';
            sendTweetBtn.disabled = true;
            sendTweetBtn.style.opacity = 0.5;
        } else if (remaining <= 20) {
            charRingProgress.style.stroke = '#f59e0b'; // Amber
            charCountLabel.style.color = '#f59e0b';
            sendTweetBtn.disabled = false;
            sendTweetBtn.style.opacity = 1;
        } else {
            charRingProgress.style.stroke = '#1d9bf0'; // Sky blue
            charCountLabel.style.color = 'var(--text-muted)';
            sendTweetBtn.disabled = false;
            sendTweetBtn.style.opacity = 1;
        }
    };

    const openTweetModal = (entry, update) => {
        const cleanContent = stripHtml(update.description).replace(/\s+/g, ' ').trim();
        const dateStr = entry.title;
        const categoryStr = update.category;
        const link = entry.link || 'https://cloud.google.com/bigquery/docs/release-notes';
        
        // Create initial premium draft template
        // "BigQuery Feature (July 01, 2026): You can now use TimesFM models..."
        let draftSnippet = `BigQuery ${categoryStr} (${dateStr}): ${cleanContent}`;
        let linkSuffix = `\n\nRead details: ${link}`;
        
        // Ensure snippet is truncated if it exceeds limit with the link suffix
        const totalMaxSnippetLen = 280 - TCO_LINK_LENGTH - 16; // 16 is space + newlines overhead
        
        if (draftSnippet.length > totalMaxSnippetLen) {
            draftSnippet = draftSnippet.substring(0, totalMaxSnippetLen - 3) + '...';
        }
        
        tweetTextarea.value = `${draftSnippet}${linkSuffix}`;
        updateTweetCharacterCount();
        
        tweetModal.classList.add('open');
        tweetModal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden'; // Lock background scrolling
        tweetTextarea.focus();
        
        // Select text for user's convenience
        tweetTextarea.setSelectionRange(0, tweetTextarea.value.length);
    };

    const closeTweetModal = () => {
        tweetModal.classList.remove('open');
        tweetModal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = ''; // Unlock body scroll
    };

    // Textarea input watcher
    tweetTextarea.addEventListener('input', updateTweetCharacterCount);

    // Modal click controls
    closeModalBtn.addEventListener('click', closeTweetModal);
    cancelTweetBtn.addEventListener('click', closeTweetModal);
    
    // Close on overlay background click
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeTweetModal();
        }
    });

    // Close on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && tweetModal.classList.contains('open')) {
            closeTweetModal();
        }
    });

    // Share/Publish to X action
    sendTweetBtn.addEventListener('click', () => {
        const text = tweetTextarea.value;
        const xIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(xIntentUrl, '_blank', 'width=550,height=420,referrerpolicy=no-referrer');
        closeTweetModal();
        showToast('Redirected to Twitter/X to post!');
    });

    // ==========================================================================
    // Initializer
    // ==========================================================================
    initTheme();
    fetchReleaseNotes();
});
