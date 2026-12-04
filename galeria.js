// Sterowanie galeria zdjec na podstronie "O smogu".
document.addEventListener('DOMContentLoaded', () => {
    const viewport = document.querySelector('#galeria-viewport');
    const track = document.querySelector('#galeria-tor');
    const previousButton = document.querySelector('#galeria-wstecz');
    const nextButton = document.querySelector('#galeria-dalej');
    const counter = document.querySelector('#galeria-licznik');

    // Skrypt jest dolaczony tylko do podstrony z galeria, ale sprawdzamy elementy na wszelki wypadek.
    if (!viewport || !track || !previousButton || !nextButton || !counter) return;

    const cards = Array.from(track.querySelectorAll('.galeria-karta'));
    if (cards.length === 0) return;

    let currentIndex = 0;

    const getVisibleCards = () => {
        const cardWidth = cards[0].getBoundingClientRect().width;
        const styles = window.getComputedStyle(track);
        const gap = parseFloat(styles.columnGap || styles.gap) || 0;
        if (!cardWidth) return 1;
        return Math.max(1, Math.floor((viewport.clientWidth + gap) / (cardWidth + gap)));
    };

    const getLastIndex = () => Math.max(0, cards.length - getVisibleCards());

    const updateGallery = () => {
        const lastIndex = getLastIndex();
        currentIndex = Math.min(Math.max(currentIndex, 0), lastIndex);
        const trackLeft = track.getBoundingClientRect().left;
        const cardLeft = cards[currentIndex].getBoundingClientRect().left;
        const slideOffset = cardLeft - trackLeft;
        track.style.transform = `translateX(-${slideOffset}px)`;
        previousButton.disabled = currentIndex === 0;
        nextButton.disabled = currentIndex === lastIndex;
    };

    previousButton.addEventListener('click', () => {
        currentIndex -= 1;
        updateGallery();
    });

    nextButton.addEventListener('click', () => {
        currentIndex += 1;
        updateGallery();
    });



    window.addEventListener('resize', updateGallery);
    window.addEventListener('load', updateGallery);
    updateGallery();
});
