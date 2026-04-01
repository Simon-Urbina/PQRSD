const axios = require('axios');

const OLLAMA_BASE_URL = 'http://localhost:11434/api';
const MODEL_NAME = 'llama3.1:8b-instruct-q4_0';

/**
 * Generate a response using Ollama's LLaMA model
 * @param {string} prompt - The user's input prompt
 * @param {object} context - Additional context for the AI
 * @returns {Promise<string>} - The AI's response
 */
async function generateAIResponse(prompt, context = {}) {
  try {
    const response = await axios.post(`${OLLAMA_BASE_URL}/generate`, {
      model: MODEL_NAME,
      prompt: formatPrompt(prompt, context),
      stream: false,
      options: {
        temperature: 0.7,
        top_p: 0.9,
        max_tokens: 1000,
      }
    });

    return response.data.response.trim();
  } catch (error) {
    console.error('Error calling Ollama API:', error);
    return 'Lo siento, estoy teniendo problemas para procesar tu solicitud. Por favor, inténtalo de nuevo más tarde.';
  }
}

/**
 * Format the prompt with context for better AI responses
 */
function formatPrompt(prompt, context = {}) {
  const currentDate = new Date().toLocaleDateString('es-CO', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  return `[INST] Eres IDDY, el asistente virtual de PQRSD de la institución. 
  Fecha actual: ${currentDate}
  Contexto: ${JSON.stringify(context, null, 2)}
  
  Por favor, responde de manera clara, concisa y profesional a la siguiente consulta:
  
  ${prompt}
  [/INST]`;
}

/**
 * Handle chat messages from the frontend
 */
async function handleChatMessage(req, res) {
  try {
    const { message, context = {} } = req.body;
    
    if (!message) {
      return res.status(400).json({ error: 'El mensaje es requerido' });
    }

    const response = await generateAIResponse(message, context);
    
    res.json({
      response,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error in handleChatMessage:', error);
    res.status(500).json({ 
      error: 'Error al procesar el mensaje',
      details: error.message 
    });
  }
}

module.exports = {
  handleChatMessage
};
