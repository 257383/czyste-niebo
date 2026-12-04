// Lista miast z pliku JSON i pogoda z Open-Meteo na podstronie "O smogu".
document.addEventListener('DOMContentLoaded', () => {
    const listaMiast = document.querySelector('#listaMiast');
    const pogoda = document.querySelector('#pogoda');

    // Skrypt jest dolaczony tylko do podstrony "O smogu", ale sprawdzamy elementy na wszelki wypadek.
    if (!listaMiast || !pogoda) return;

    const dniTygodnia = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];

    // Id miasta, o ktorego pogode pytamy jako ostatniego (gdy ktos kliknie kilka miast szybko po sobie).
    let wybraneId = null;

    // Lista zapasowa: uzywana, gdy nie da sie wczytac data/miasta.json
    // (zla sciezka albo strona otwarta z dysku - file://, gdzie przegladarka blokuje fetch).
    const miastaZapasowe = [
        { id: 1, nazwa: 'Łódź', wojewodztwo: 'łódzkie', lat: 51.759, lon: 19.456 },
        { id: 2, nazwa: 'Nowa Ruda', wojewodztwo: 'dolnośląskie', lat: 50.578, lon: 16.497 },
        { id: 3, nazwa: 'Warszawa', wojewodztwo: 'mazowieckie', lat: 52.230, lon: 21.012 },
        { id: 4, nazwa: 'Żywiec', wojewodztwo: 'śląskie', lat: 49.686, lon: 19.194 },
        { id: 5, nazwa: 'Kraków', wojewodztwo: 'małopolskie', lat: 50.065, lon: 19.945 }
    ];

    // Zwraca np. "Piątek (20.11.2026)". Tekst "RRRR-MM-DD" czytamy jako date lokalna.
    const formatujDzien = (data) => {
        const dataObj = typeof data === 'string' ? new Date(`${data}T00:00:00`) : data;
        return `${dniTygodnia[dataObj.getDay()]} (${dataObj.toLocaleDateString('pl-PL')})`;
    };

    // Mapa Leaflet: widok startowy to cala Polska.
    let mapa = null;
    let marker = null;
    if (typeof L !== 'undefined' && document.querySelector('#mapa')) {
        mapa = L.map('mapa').setView([52.0, 19.0], 6);
        // OSM blokuje kafelki (403), gdy strona jest otwarta z dysku (file://) - brak naglowka Referer.
        // Dlatego uzywamy kafelkow CARTO (oparte na danych OpenStreetMap), a przy bledzie ladowania - Esri.
        const warstwa = L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
            subdomains: 'abcd',
            maxZoom: 19,
            attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
        }).addTo(mapa);

        let uzytoZapasowej = false;
        warstwa.on('tileerror', () => {
            if (uzytoZapasowej) return;
            uzytoZapasowej = true;
            mapa.removeLayer(warstwa);
            L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
                maxZoom: 18,
                attribution: 'Tiles &copy; Esri'
            }).addTo(mapa);
        });
    }

    // Usuwa poprzedni marker, ustawia nowy z oknem informacyjnym i centruje mape.
    const pokazNaMapie = (miasto) => {
        if (!mapa) return;
        if (marker) mapa.removeLayer(marker);
        mapa.setView([miasto.lat, miasto.lon], 10);
        marker = L.marker([miasto.lat, miasto.lon])
            .addTo(mapa)
            .bindPopup(`
                <strong>${miasto.nazwa}</strong>
                <br>
                Województwo: ${miasto.wojewodztwo}
            `);
        marker.openPopup();
    };

    // Wykresy Chart.js z prognozy Open-Meteo: temperatura (liniowy) i opady (slupkowy).
    let wykresy = [];

    const usunWykresy = () => {
        wykresy.forEach(wykres => wykres.destroy());
        wykresy = [];
    };

    const rysujWykresy = (daily) => {
        // Gdy biblioteka Chart.js sie nie zaladowala (np. brak internetu), pomijamy wykresy.
        if (typeof Chart === 'undefined') return;

        const kanwaTemp = document.querySelector('#wykresTemp');
        const kanwaOpady = document.querySelector('#wykresOpady');
        if (!kanwaTemp || !kanwaOpady) return;

        const etykiety = daily.time.map(dzien =>
            new Date(`${dzien}T00:00:00`).toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'numeric' }));
        const bezAnimacji = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        const opcje = (tytul, jednostka) => {
            const o = {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { title: { display: true, text: tytul } },
                scales: { y: { title: { display: true, text: jednostka } } }
            };
            if (bezAnimacji) o.animation = false;
            return o;
        };

        wykresy.push(new Chart(kanwaTemp, {
            type: 'line',
            data: {
                labels: etykiety,
                datasets: [
                    { label: 'Maks. (°C)', data: daily.temperature_2m_max, borderColor: '#c0392b', backgroundColor: '#c0392b', tension: 0.3 },
                    { label: 'Min. (°C)', data: daily.temperature_2m_min, borderColor: '#2f6fa5', backgroundColor: '#2f6fa5', tension: 0.3 }
                ]
            },
            options: opcje('Prognoza temperatury na 3 dni', '°C')
        }));

        wykresy.push(new Chart(kanwaOpady, {
            type: 'bar',
            data: {
                labels: etykiety,
                datasets: [{ label: 'Opady (mm)', data: daily.precipitation_sum, backgroundColor: '#4f7a5a' }]
            },
            options: opcje('Prognozowana suma opadów', 'mm')
        }));
    };

    const pokazPogode = (miasto) => {
        wybraneId = miasto.id;
        pokazNaMapie(miasto);
        usunWykresy();
        pogoda.innerHTML = '<p>Ładowanie danych...</p>';

        // Adres w jednej linii (bez przelamań), skladany z kilku czesci dla czytelnosci.
        const adres = 'https://api.open-meteo.com/v1/forecast'
            + `?latitude=${miasto.lat}&longitude=${miasto.lon}`
            + '&current=temperature_2m,wind_speed_10m'
            + '&daily=temperature_2m_max,temperature_2m_min,precipitation_sum'
            + '&forecast_days=3&timezone=auto';

        fetch(adres)
            .then(response => {
                if (!response.ok) throw new Error(`Błąd HTTP ${response.status}`);
                return response.json();
            })
            .then(data => {
                if (wybraneId !== miasto.id) return;

                const wiersze = data.daily.time.map((dzien, i) => `
                    <tr>
                        <td>${formatujDzien(dzien)}</td>
                        <td>${data.daily.temperature_2m_min[i]} °C</td>
                        <td>${data.daily.temperature_2m_max[i]} °C</td>
                        <td>${data.daily.precipitation_sum[i]} mm</td>
                    </tr>`).join('');

                pogoda.innerHTML = `
                    <h3>${miasto.nazwa}</h3>
                    <p class="pogoda-data">Dziś: ${formatujDzien(new Date())}</p>
                    <p><strong>Województwo:</strong> ${miasto.wojewodztwo}</p>
                    <hr>
                    <h4>Aktualna pogoda</h4>
                    <p>🌡️ <strong>Temperatura:</strong> ${data.current.temperature_2m} °C</p>
                    <p>💨 <strong>Prędkość wiatru:</strong> ${data.current.wind_speed_10m} km/h</p>
                    <hr>
                    <h4>Prognoza na 3 dni</h4>
                    <table>
                        <tr>
                            <th>Data</th>
                            <th>Min</th>
                            <th>Max</th>
                            <th>Opady</th>
                        </tr>${wiersze}
                    </table>
                    <hr>
                    <h4>Wykresy prognozy</h4>
                    <div class="wykres"><canvas id="wykresTemp" role="img" aria-label="Wykres liniowy: prognozowana temperatura minimalna i maksymalna na 3 dni"></canvas></div>
                    <div class="wykres"><canvas id="wykresOpady" role="img" aria-label="Wykres słupkowy: prognozowana suma opadów na 3 dni"></canvas></div>
                `;
                rysujWykresy(data.daily);
            })
            .catch(error => {
                console.error(error);
                if (wybraneId !== miasto.id) return;
                pogoda.innerHTML = '<p>Nie udało się pobrać danych pogodowych.</p>';
            });
    };

    const wybierz = (li, miasto) => {
        listaMiast.querySelectorAll('li').forEach(el => {
            el.classList.remove('wybrany');
            el.removeAttribute('aria-current');
        });
        li.classList.add('wybrany');
        li.setAttribute('aria-current', 'true');
        pokazPogode(miasto);
    };

    const pokazListe = (miasta) => {
        miasta.forEach(miasto => {
            const li = document.createElement('li');
            li.textContent = `${miasto.nazwa}, ${miasto.wojewodztwo}`;
            li.style.cursor = 'pointer';
            li.tabIndex = 0;

            li.addEventListener('click', () => wybierz(li, miasto));
            li.addEventListener('keydown', (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    wybierz(li, miasto);
                }
            });

            listaMiast.appendChild(li);
        });
    };

    // Najpierw proba wczytania pliku JSON; przy bledzie uzywamy listy zapasowej.
    fetch('data/miasta.json')
        .then(response => {
            if (!response.ok) throw new Error(`Błąd HTTP ${response.status}`);
            return response.json();
        })
        .catch(error => {
            console.warn('Nie udało się wczytać data/miasta.json, używam listy zapasowej.', error);
            return miastaZapasowe;
        })
        .then(pokazListe);
});
