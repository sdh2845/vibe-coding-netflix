const API_KEY = "2cea021e97186ee24cbca5f45506488e";
const NOW_PLAYING_URL = `https://api.themoviedb.org/3/movie/now_playing?api_key=${API_KEY}&language=ko-KR&page=1`;
const GENRE_URL = `https://api.themoviedb.org/3/genre/movie/list?api_key=${API_KEY}&language=ko-KR`;
const POSTER_BASE_URL = "https://image.tmdb.org/t/p/w500";
const BACKDROP_BASE_URL = "https://image.tmdb.org/t/p/original";

const movieGrid = document.getElementById("movie-grid");
const recommendGrid = document.getElementById("recommend-grid");
const heroBanner = document.getElementById("hero-banner");
const trendingCarousel = document.getElementById("carousel-trending");
const topRatedCarousel = document.getElementById("carousel-top-rated");
const leavingCarousel = document.getElementById("carousel-leaving");
const statusText = document.getElementById("status");
const sortSelect = document.getElementById("sort-select");
const genreSelect = document.getElementById("genre-select");

let allMovies = [];
let genreMap = {};
const movieDetailsCache = new Map();
const trailerCache = new Map();

async function fetchNowPlayingMovies() {
  try {
    const [moviesResponse, genresResponse] = await Promise.all([
      fetch(NOW_PLAYING_URL),
      fetch(GENRE_URL),
    ]);

    if (!moviesResponse.ok) {
      throw new Error(`API 요청 실패: ${moviesResponse.status}`);
    }

    const movieData = await moviesResponse.json();
    const movies = movieData.results || [];

    if (genresResponse.ok) {
      const genreData = await genresResponse.json();
      genreMap = Object.fromEntries(
        (genreData.genres || []).map((genre) => [genre.id, genre.name])
      );
    }

    allMovies = movies;
    renderHeroBanner(allMovies);
    renderCarousels(allMovies);
    renderRecommendations(allMovies);
    initControls(allMovies);
    applyListControls();
  } catch (error) {
    statusText.textContent = "영화 데이터를 가져오지 못했습니다.";
    console.error(error);
  }
}

function renderHeroBanner(movies) {
  heroBanner.innerHTML = "";
  if (movies.length === 0) {
    return;
  }

  const topMovie = [...movies].sort(
    (a, b) => Number(b.popularity || 0) - Number(a.popularity || 0)
  )[0];

  const backdropPath = topMovie.backdrop_path || topMovie.poster_path;
  const backdropUrl = backdropPath
    ? `${BACKDROP_BASE_URL}${backdropPath}`
    : "https://via.placeholder.com/1280x720?text=No+Backdrop";

  const backdrop = document.createElement("div");
  backdrop.className = "hero-backdrop";
  backdrop.style.backgroundImage = `url(${backdropUrl})`;

  const overlay = document.createElement("div");
  overlay.className = "hero-overlay";

  const content = document.createElement("div");
  content.className = "hero-content";

  const kicker = document.createElement("p");
  kicker.className = "hero-kicker";
  kicker.textContent = "TODAY'S MAIN PICK";

  const title = document.createElement("h2");
  title.className = "hero-title";
  title.textContent = topMovie.title || "제목 없음";

  const overview = document.createElement("p");
  overview.className = "hero-overview";
  overview.textContent =
    topMovie.overview?.trim() || "줄거리 정보가 아직 없습니다.";

  const meta = document.createElement("p");
  meta.className = "hero-meta";
  meta.textContent = `평점 ${Number(topMovie.vote_average || 0).toFixed(
    1
  )} | 개봉일 ${topMovie.release_date || "정보 없음"} | 인기도 ${Number(
    topMovie.popularity || 0
  ).toFixed(1)}`;

  const trailerBtn = document.createElement("a");
  trailerBtn.className = "trailer-btn";
  trailerBtn.href = "#";
  trailerBtn.textContent = "예고편 보기";
  trailerBtn.addEventListener("click", async (event) => {
    event.preventDefault();
    await openTrailer(topMovie.id);
  });

  content.append(kicker, title, overview, meta, trailerBtn);
  heroBanner.append(backdrop, overlay, content);
}

function renderCarousels(movies) {
  const trending = [...movies]
    .sort((a, b) => Number(b.popularity || 0) - Number(a.popularity || 0))
    .slice(0, 12);
  const topRated = [...movies]
    .sort((a, b) => Number(b.vote_average || 0) - Number(a.vote_average || 0))
    .slice(0, 12);
  const leavingSoon = [...movies]
    .sort((a, b) => daysSinceRelease(b.release_date) - daysSinceRelease(a.release_date))
    .slice(0, 12);

  renderCarouselRow(trendingCarousel, trending);
  renderCarouselRow(topRatedCarousel, topRated);
  renderCarouselRow(leavingCarousel, leavingSoon);
}

function renderCarouselRow(container, movies) {
  container.innerHTML = "";
  for (const movie of movies) {
    const card = createMovieCard(movie, { compact: true, overlayEnabled: true });
    container.appendChild(card);
  }
}

function initControls(movies) {
  const genreIds = new Set();

  for (const movie of movies) {
    for (const genreId of movie.genre_ids || []) {
      if (genreMap[genreId]) {
        genreIds.add(genreId);
      }
    }
  }

  genreSelect.innerHTML = '<option value="all">전체 장르</option>';

  [...genreIds]
    .sort((a, b) => genreMap[a].localeCompare(genreMap[b], "ko"))
    .forEach((genreId) => {
      const option = document.createElement("option");
      option.value = String(genreId);
      option.textContent = genreMap[genreId];
      genreSelect.appendChild(option);
    });

  sortSelect.addEventListener("change", applyListControls);
  genreSelect.addEventListener("change", applyListControls);
}

function applyListControls() {
  const selectedGenre = genreSelect.value;
  const selectedSort = sortSelect.value;

  let list = [...allMovies];

  if (selectedGenre !== "all") {
    const genreId = Number(selectedGenre);
    list = list.filter((movie) => (movie.genre_ids || []).includes(genreId));
  }

  list.sort((a, b) => {
    if (selectedSort === "rating_desc") {
      return Number(b.vote_average || 0) - Number(a.vote_average || 0);
    }
    if (selectedSort === "release_desc") {
      return new Date(b.release_date || 0) - new Date(a.release_date || 0);
    }
    if (selectedSort === "title_asc") {
      return (a.title || "").localeCompare(b.title || "", "ko");
    }
    return Number(b.popularity || 0) - Number(a.popularity || 0);
  });

  renderMovies(list);
}

function renderMovies(movies) {
  movieGrid.innerHTML = "";

  if (movies.length === 0) {
    statusText.textContent = "조건에 맞는 영화가 없습니다.";
    return;
  }

  statusText.textContent = `${movies.length}개의 영화를 불러왔습니다.`;

  for (const movie of movies) {
    const card = createMovieCard(movie, { compact: false, overlayEnabled: false });
    movieGrid.appendChild(card);
  }
}

function renderRecommendations(movies) {
  recommendGrid.innerHTML = "";

  const topMovies = [...movies]
    .sort((a, b) => Number(b.popularity || 0) - Number(a.popularity || 0))
    .slice(0, 3);

  for (const [index, movie] of topMovies.entries()) {
    const card = createMovieCard(movie, { compact: false, overlayEnabled: false });

    const rankBadge = document.createElement("span");
    rankBadge.className = "rank-badge";
    rankBadge.textContent = `TOP ${index + 1}`;

    card.appendChild(rankBadge);
    recommendGrid.appendChild(card);
  }
}

function createMovieCard(movie, options = {}) {
  const compact = options.compact || false;
  const overlayEnabled = options.overlayEnabled || false;
  const card = document.createElement("figure");
  card.className = "movie-card";
  if (compact) {
    card.classList.add("compact");
  }

  const image = document.createElement("img");
  image.src = movie.poster_path
    ? `${POSTER_BASE_URL}${movie.poster_path}`
    : "https://via.placeholder.com/500x750?text=No+Image";
  image.alt = `${movie.title} 포스터`;
  image.loading = "lazy";

  const caption = document.createElement("figcaption");

  const title = document.createElement("p");
  title.className = "movie-title";
  title.textContent = movie.title || "제목 없음";

  const genreTags = document.createElement("div");
  genreTags.className = "genre-tags";
  const genres = (movie.genre_ids || [])
    .map((id) => genreMap[id])
    .filter(Boolean)
    .slice(0, 2);

  if (genres.length > 0) {
    for (const genre of genres) {
      const tag = document.createElement("span");
      tag.className = "genre-tag";
      tag.textContent = genre;
      genreTags.appendChild(tag);
    }
  }

  const releaseDate = document.createElement("p");
  releaseDate.className = "movie-meta";
  releaseDate.textContent = `개봉일: ${movie.release_date || "정보 없음"}`;

  const dday = document.createElement("p");
  dday.className = "movie-meta";
  dday.textContent = `상영일: ${formatDday(movie.release_date)}`;

  const popularity = document.createElement("p");
  popularity.className = "movie-meta";
  popularity.textContent = `인기도: ${Number(movie.popularity || 0).toFixed(1)}`;

  const ratingBadge = document.createElement("span");
  ratingBadge.className = "rating-badge";
  ratingBadge.textContent = `평점 ${Number(movie.vote_average || 0).toFixed(1)}`;

  caption.append(title, genreTags, releaseDate, dday, popularity);
  card.append(image, caption);
  card.appendChild(ratingBadge);

  if (overlayEnabled) {
    attachOverlay(card, movie);
  }

  return card;
}

function attachOverlay(card, movie) {
  const overlay = document.createElement("div");
  overlay.className = "hover-overlay";
  overlay.innerHTML = `
    <p class="overlay-title">${movie.title || "제목 없음"}</p>
    <p class="overlay-meta">평점 ${Number(movie.vote_average || 0).toFixed(
      1
    )} · 러닝타임 불러오는 중...</p>
    <p class="overlay-overview">${
      movie.overview?.trim() || "줄거리 정보가 없습니다."
    }</p>
  `;
  card.appendChild(overlay);

  let detailsLoaded = false;
  const handleEnter = async () => {
    if (detailsLoaded) {
      return;
    }
    detailsLoaded = true;
    const details = await fetchMovieDetails(movie.id);
    const meta = overlay.querySelector(".overlay-meta");
    if (meta) {
      const runtime = details?.runtime ? `${details.runtime}분` : "정보 없음";
      meta.textContent = `평점 ${Number(movie.vote_average || 0).toFixed(
        1
      )} · 러닝타임 ${runtime}`;
    }
  };

  card.addEventListener("mouseenter", handleEnter, { once: true });
}

async function fetchMovieDetails(movieId) {
  if (movieDetailsCache.has(movieId)) {
    return movieDetailsCache.get(movieId);
  }

  try {
    const response = await fetch(
      `https://api.themoviedb.org/3/movie/${movieId}?api_key=${API_KEY}&language=ko-KR`
    );
    if (!response.ok) {
      return null;
    }
    const detailData = await response.json();
    movieDetailsCache.set(movieId, detailData);
    return detailData;
  } catch (error) {
    console.error(error);
    return null;
  }
}

async function openTrailer(movieId) {
  let trailerUrl = trailerCache.get(movieId);

  if (!trailerUrl) {
    trailerUrl = await fetchTrailerUrl(movieId);
    if (trailerUrl) {
      trailerCache.set(movieId, trailerUrl);
    }
  }

  if (trailerUrl) {
    window.open(trailerUrl, "_blank", "noopener,noreferrer");
    return;
  }

  alert("예고편을 찾지 못했습니다.");
}

async function fetchTrailerUrl(movieId) {
  try {
    const response = await fetch(
      `https://api.themoviedb.org/3/movie/${movieId}/videos?api_key=${API_KEY}&language=ko-KR`
    );
    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    const videos = data.results || [];
    const trailer = videos.find(
      (video) => video.site === "YouTube" && video.type === "Trailer"
    );
    if (!trailer?.key) {
      return null;
    }
    return `https://www.youtube.com/watch?v=${trailer.key}`;
  } catch (error) {
    console.error(error);
    return null;
  }
}

function formatDday(releaseDateText) {
  if (!releaseDateText) {
    return "정보 없음";
  }

  const releaseDate = new Date(releaseDateText);
  if (Number.isNaN(releaseDate.getTime())) {
    return "정보 없음";
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const releaseDay = new Date(
    releaseDate.getFullYear(),
    releaseDate.getMonth(),
    releaseDate.getDate()
  );

  const msPerDay = 1000 * 60 * 60 * 24;
  const diffDays = Math.round((releaseDay - today) / msPerDay);

  if (diffDays > 0) {
    return `D-${diffDays}`;
  }
  if (diffDays === 0) {
    return "D-Day";
  }
  return `개봉 ${Math.abs(diffDays)}일째`;
}

function daysSinceRelease(releaseDateText) {
  if (!releaseDateText) {
    return -99999;
  }

  const date = new Date(releaseDateText);
  if (Number.isNaN(date.getTime())) {
    return -99999;
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const releaseDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.floor((today - releaseDay) / msPerDay);
}

fetchNowPlayingMovies();
