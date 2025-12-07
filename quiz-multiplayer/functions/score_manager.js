// functions/score_manager.js

// Estructura de Datos en Memoria (NO PERSISTENTE en entorno Serverless de producción)
/**
 * Estructura de gameSessions:
 * {
 * 'pin_sala': {
 * players: [
 * { name: 'Jugador 1', score: 1200, lastUpdated: 1700000000 },
 * // ... otros jugadores
 * ]
 * }
 * }
 */
let gameSessions = {};

// Constantes de Puntuación
const BASE_SCORE = 1000;
const MAX_VELOCITY_BONUS = 200;
const MAX_TIME_FOR_BONUS = 10; // Segundos

// Función principal de Netlify Handler
exports.handler = async (event, context) => {
    // Netlify Functions usan la URL para determinar la ruta
    const path = event.path.replace('/.netlify/functions/score_manager', '');
    const method = event.httpMethod;

    // Parsea el cuerpo si existe
    let data;
    try {
        if (event.body) {
            data = JSON.parse(event.body);
        }
    } catch (e) {
        return {
            statusCode: 400,
            body: JSON.stringify({ message: "Invalid JSON format" }),
        };
    }

    // --- Enrutamiento ---
    if (path === '/start' && method === 'POST') {
        return handleStart(data);
    } else if (path === '/submit_score' && method === 'POST') {
        return handleSubmitScore(data);
    } else if (path === '/ranking' && (method === 'GET' || method === 'POST')) {
        return handleRanking(data);
    } else {
        return {
            statusCode: 404,
            body: JSON.stringify({ message: "Not Found" }),
        };
    }
};

/**
 * Endpoint: /start (POST)
 * Inicializa la sesión o permite unirse a una existente.
 */
function handleStart(data) {
    const { name, pin } = data;

    if (!name || !pin) {
        return {
            statusCode: 400,
            body: JSON.stringify({ message: "Name and PIN are required." }),
        };
    }

    if (!gameSessions[pin]) {
        // Inicializar nueva sesión
        gameSessions[pin] = {
            players: []
        };
        console.log(`Session ${pin} created.`);
    }

    // Si el jugador ya existe, lo eliminamos (para permitir un nuevo intento)
    gameSessions[pin].players = gameSessions[pin].players.filter(p => p.name !== name);

    return {
        statusCode: 200,
        body: JSON.stringify({ message: "Session initialized or joined." }),
    };
}

/**
 * Endpoint: /submit_score (POST)
 * Almacena el resultado final del jugador.
 */
function handleSubmitScore(data) {
    const { pin, name, score } = data;

    if (!pin || !name || typeof score !== 'number') {
        return {
            statusCode: 400,
            body: JSON.stringify({ success: false, message: "Invalid data." }),
        };
    }

    if (!gameSessions[pin]) {
        return {
            statusCode: 404,
            body: JSON.stringify({ success: false, message: "Room PIN not found." }),
        };
    }

    // Buscamos si el jugador ya está en la sesión
    const existingPlayerIndex = gameSessions[pin].players.findIndex(p => p.name === name);
    
    // El cliente está diseñado para enviar la puntuación solo una vez al final.
    // Si ya existe, lo sobrescribimos o actualizamos.
    const newPlayerData = {
        name: name,
        score: score, // Almacenamos la puntuación final
        lastUpdated: Date.now()
    };

    if (existingPlayerIndex > -1) {
        gameSessions[pin].players[existingPlayerIndex] = newPlayerData;
    } else {
        gameSessions[pin].players.push(newPlayerData);
    }
    
    console.log(`Score submitted for ${name} in room ${pin}: ${score}`);

    return {
        statusCode: 200,
        body: JSON.stringify({ success: true, message: "Score recorded." }),
    };
}

/**
 * Endpoint: /ranking (GET/POST)
 * Devuelve el array de jugadores ordenado.
 */
function handleRanking(data) {
    const pin = data ? data.pin : (event.queryStringParameters ? event.queryStringParameters.pin : null);

    if (!pin) {
        return {
            statusCode: 400,
            body: JSON.stringify({ message: "PIN is required." }),
        };
    }

    const session = gameSessions[pin];

    if (!session) {
        return {
            statusCode: 404,
            body: JSON.stringify({ ranking: [], message: "No active session found for this PIN." }),
        };
    }

    // Clonar y ordenar la lista de jugadores por puntuación (mayor a menor)
    const sortedRanking = [...session.players].sort((a, b) => b.score - a.score);

    return {
        statusCode: 200,
        body: JSON.stringify({ ranking: sortedRanking }),
    };
}