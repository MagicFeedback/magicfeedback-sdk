import DOMPurify from 'dompurify';

const isHttps = (value: string | null): boolean => {
    if (!value) return false;
    try {
        return new URL(value).protocol === 'https:';
    } catch {
        return false;
    }
};

export const isAllowedEmbedUrl = (value: string | null): boolean => {
    if (!value) return false;
    try {
        const url = new URL(value);
        if (url.protocol !== 'https:') return false;
        const {hostname, pathname} = url;
        if (hostname === 'www.youtube.com' || hostname === 'youtube.com' || hostname === 'www.youtube-nocookie.com') return pathname.startsWith('/embed/');
        if (hostname === 'player.vimeo.com') return pathname.startsWith('/video/');
        return false;
    } catch {
        return false;
    }
};

let purifier: ReturnType<typeof DOMPurify> | null = null;

const getPurifier = () => {
    if (purifier) return purifier;
    const instance = DOMPurify(window);
    instance.addHook('uponSanitizeElement', (node) => {
        const el = node as Element;
        const tag = el.nodeName?.toLowerCase();
        if (tag === 'iframe' && !isAllowedEmbedUrl(el.getAttribute('src'))) {
            el.parentNode?.removeChild(el);
        } else if (tag === 'video' || tag === 'source') {
            if (!isHttps(el.getAttribute('src'))) el.removeAttribute('src');
        }
        if (tag === 'video' && !isHttps(el.getAttribute('poster'))) el.removeAttribute('poster');
    });
    purifier = instance;
    return instance;
};

export const sanitizeInfoPageHtml = (value: string): string => {
    if (!value) return '';
    if (typeof window === 'undefined') return value.replace(/<[^>]*>/g, '');
    return getPurifier().sanitize(value, {
        ADD_TAGS: ['iframe', 'video', 'source'],
        ADD_ATTR: ['allow', 'allowfullscreen', 'frameborder', 'title', 'width', 'height', 'controls', 'playsinline', 'poster', 'muted', 'loop', 'referrerpolicy', 'target'],
    });
};
