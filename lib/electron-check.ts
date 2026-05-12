export const isElectron = () => {
    if (typeof window !== 'undefined' && window.electronAPI) {
        return true;
    }
    return false;
};
