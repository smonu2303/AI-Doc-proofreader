
import { GoogleGenAI, Type } from "@google/genai";
import type { BoundingBox, BlazeError } from "@/types";

export interface SpellingCorrection {
    word: string;
    suggestions: string[];
}

export interface GrammarCorrection {
    incorrectPhrase: string;
    suggestedPhrase: string;
    explanation: string;
}

export interface AnalysisResult {
    spelling: SpellingCorrection[];
    grammar: GrammarCorrection[];
}

export interface BlazeAnalysisResult {
    errors: Omit<BlazeError, 'key'>[];
}


const getAiClient = () => new GoogleGenAI({ apiKey: process.env.API_KEY as string });

const commonPromptInstructions = `You are an expert proofreader. Your task is to meticulously analyze the text for spelling mistakes and grammar errors, paying close attention to the context.

Instructions:
1.  **Be Thorough**: Identify all spelling errors. Look for common typographical mistakes like transposed letters (e.g., 'hte' for 'the'), incorrect vowels (e.g., 'buisness' for 'business'), and extra or missing letters (e.g., 'adress' for 'address').
2.  **Context is Key**: The text may contain specialized vocabulary, technical terms, product codes, proper nouns (like company or people's names), and acronyms. Use the surrounding text to determine if a word is a specialized term rather than a misspelling. Do NOT flag these as errors. Focus only on clear misspellings of common English words.
3.  **Smarter Suggestions**: When suggesting a correction for a misspelled word, the suggestion must make sense in the context of the sentence. Analyze the surrounding words to provide the most relevant correction. For example, if you see "recieved", and the sentence is about mail, "received" is a good suggestion.
4.  **Grammar Check**: Identify grammatical errors, including incorrect sentence structure, verb tense, punctuation, and awkward phrasing. Provide corrections that are both grammatically correct and stylistically appropriate for the context.

Provide your analysis in the specified JSON format.
- For each spelling error, provide the misspelled word and up to 3 contextually relevant correction suggestions.
- For each grammar error, provide the incorrect phrase, a suggested correction, and a brief explanation of the error.
`;


export const analyzeImageText = async (images: {data: string, mimeType: string}[]): Promise<AnalysisResult> => {
    try {
        const ai = getAiClient();
        const imageParts = images.map(image => ({
            inlineData: {
                mimeType: image.mimeType,
                data: image.data,
            },
        }));

        const textPart = {
            text: `First, extract all text from the provided image(s) of a document, then proofread the extracted text.`
        };

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: { parts: [textPart, ...imageParts] },
            config: {
                systemInstruction: commonPromptInstructions,
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        spelling: {
                            type: Type.ARRAY,
                            description: "A list of misspelled words and their correction suggestions.",
                            items: {
                                type: Type.OBJECT,
                                properties: {
                                    word: { type: Type.STRING, description: "The misspelled word." },
                                    suggestions: { type: Type.ARRAY, description: "A list of suggestions.", items: { type: Type.STRING } }
                                },
                                required: ["word", "suggestions"]
                            }
                        },
                        grammar: {
                            type: Type.ARRAY,
                            description: "A list of grammatical errors and their corrections.",
                            items: {
                                type: Type.OBJECT,
                                properties: {
                                    incorrectPhrase: { type: Type.STRING, description: "The phrase with a grammatical error." },
                                    suggestedPhrase: { type: Type.STRING, description: "The suggested correction." },
                                    explanation: { type: Type.STRING, description: "A brief explanation of the error." }
                                },
                                required: ["incorrectPhrase", "suggestedPhrase", "explanation"]
                            }
                        }
                    },
                    required: ["spelling", "grammar"],
                }
            }
        });

        const jsonString = response.text.trim();
        const result = JSON.parse(jsonString);
        return {
            spelling: result.spelling || [],
            grammar: result.grammar || [],
        };

    } catch (error) {
        console.error("Error calling Gemini API for image analysis:", error);
        throw new Error("Failed to get analysis from AI model. The response may be invalid.");
    }
}

export const analyzeText = async (text: string): Promise<AnalysisResult> => {
    try {
        const ai = getAiClient();
        const truncatedText = text.substring(0, 100000); // Truncate to avoid exceeding model limits

        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: `Analyze this text:\n"${truncatedText}"`,
            config: {
                systemInstruction: commonPromptInstructions,
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        spelling: {
                            type: Type.ARRAY,
                            description: "A list of misspelled words and their correction suggestions.",
                            items: {
                                type: Type.OBJECT,
                                properties: {
                                    word: { type: Type.STRING, description: "The misspelled word." },
                                    suggestions: { type: Type.ARRAY, description: "A list of suggestions.", items: { type: Type.STRING } }
                                },
                                required: ["word", "suggestions"]
                            }
                        },
                        grammar: {
                            type: Type.ARRAY,
                            description: "A list of grammatical errors and their corrections.",
                            items: {
                                type: Type.OBJECT,
                                properties: {
                                    incorrectPhrase: { type: Type.STRING, description: "The phrase with a grammatical error." },
                                    suggestedPhrase: { type: Type.STRING, description: "The suggested correction." },
                                    explanation: { type: Type.STRING, description: "A brief explanation of the error." }
                                },
                                required: ["incorrectPhrase", "suggestedPhrase", "explanation"]
                            }
                        }
                    },
                    required: ["spelling", "grammar"],
                }
            }
        });

        const jsonString = response.text.trim();
        const result = JSON.parse(jsonString);
        return {
            spelling: result.spelling || [],
            grammar: result.grammar || [],
        };
    } catch (error) {
        console.error("Error calling Gemini API:", error);
        throw new Error("Failed to get analysis from AI model. The response may be invalid.");
    }
};


export const analyzePdfPageBlaze = async (
    pageImage: { data: string; mimeType: string },
    pageText: string
): Promise<BlazeAnalysisResult> => {
    try {
        const ai = getAiClient();
        const systemInstruction = `You are an expert proofreader. Your task is to meticulously analyze the provided document page, which is given as both an image and extracted text. The image is the primary source of truth for content and layout.

        Instructions:
        1.  **Analyze Image First**: Prioritize the image to identify the exact location and appearance of text. Use the extracted text as a secondary reference to aid understanding.
        2.  **Identify Errors**: Find all spelling and grammar mistakes. This includes typos, incorrect punctuation, awkward phrasing, and grammatical inconsistencies. Do not flag specialized terms, names, or acronyms.
        3.  **Return Bounding Boxes**: For each error, you MUST provide its precise location on the page as a normalized bounding box. The coordinates (x, y, width, height) must be between 0.0 and 1.0. 'x' is the distance from the left edge, 'y' is the distance from the top edge.
        4.  **Provide Corrections**: For each error, provide the incorrect phrase, a suggested correction, and a brief, clear explanation for the change.
        5.  **Categorize Errors**: For each error, you MUST specify the 'errorType' as either "spelling" or "grammar".
        6.  **Format**: Your entire output must be a single JSON object matching the provided schema. Do not include any text or markdown formatting outside of the JSON structure.`;

        const imagePart = {
            inlineData: {
                mimeType: pageImage.mimeType,
                data: pageImage.data,
            },
        };

        const textPart = {
            text: `Please analyze the document in the image. Here is the extracted text for context: \n\n${pageText}`,
        };
        
        const response = await ai.models.generateContent({
            model: 'gemini-3-pro-preview',
            contents: { parts: [textPart, imagePart] },
            config: {
                systemInstruction: systemInstruction,
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        errors: {
                            type: Type.ARRAY,
                            description: "A list of spelling and grammar errors found on the page.",
                            items: {
                                type: Type.OBJECT,
                                properties: {
                                    errorType: { type: Type.STRING, description: "The type of error, either 'spelling' or 'grammar'." },
                                    incorrectPhrase: { type: Type.STRING, description: "The incorrect word or phrase as it appears on the page." },
                                    suggestedPhrase: { type: Type.STRING, description: "The suggested correction." },
                                    explanation: { type: Type.STRING, description: "A brief explanation of the error." },
                                    boundingBox: {
                                        type: Type.OBJECT,
                                        description: "The normalized coordinates of the error on the page (0-1).",
                                        properties: {
                                            x: { type: Type.NUMBER, description: "Normalized horizontal position from left." },
                                            y: { type: Type.NUMBER, description: "Normalized vertical position from top." },
                                            width: { type: Type.NUMBER, description: "Normalized width." },
                                            height: { type: Type.NUMBER, description: "Normalized height." }
                                        },
                                        required: ["x", "y", "width", "height"]
                                    }
                                },
                                required: ["errorType", "incorrectPhrase", "suggestedPhrase", "explanation", "boundingBox"]
                            }
                        }
                    },
                    required: ["errors"]
                }
            }
        });
        
        const jsonString = response.text.trim();
        const result = JSON.parse(jsonString);
        return {
            errors: result.errors || [],
        };

    } catch (error) {
        console.error("Error calling Gemini API for Blaze analysis:", error);
        throw new Error("Failed to get Blaze analysis from AI model. The response may be invalid or the model may have refused to answer.");
    }
};

export const analyzeImageForProofreading = async (
    image: { data: string; mimeType: string }
): Promise<BlazeAnalysisResult> => {
    try {
        const ai = getAiClient();
        const systemInstruction = `You are an expert proofreader. Your task is to meticulously analyze the provided image of a document.

        Instructions:
        1.  **Analyze Image Only**: The image is the only source of truth for content and layout.
        2.  **Identify Errors**: Find all spelling and grammar mistakes. This includes typos, incorrect punctuation, awkward phrasing, and grammatical inconsistencies. Do not flag specialized terms, names, or acronyms.
        3.  **Return Bounding Boxes**: For each error, you MUST provide its precise location on the page as a normalized bounding box. The coordinates (x, y, width, height) must be between 0.0 and 1.0. 'x' is the distance from the left edge, 'y' is the distance from the top edge.
        4.  **Provide Corrections**: For each error, provide the incorrect phrase, a suggested correction, and a brief, clear explanation for the change.
        5.  **Categorize Errors**: For each error, you MUST specify the 'errorType' as either "spelling" or "grammar".
        6.  **Format**: Your entire output must be a single JSON object matching the provided schema. Do not include any text or markdown formatting outside of the JSON structure.`;

        const imagePart = {
            inlineData: {
                mimeType: image.mimeType,
                data: image.data,
            },
        };
        
        const textPart = {
            text: "Analyze the document in the following image."
        };
        
        const response = await ai.models.generateContent({
            model: 'gemini-3-pro-preview',
            contents: { parts: [textPart, imagePart] },
            config: {
                systemInstruction: systemInstruction,
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        errors: {
                            type: Type.ARRAY,
                            description: "A list of spelling and grammar errors found on the page.",
                            items: {
                                type: Type.OBJECT,
                                properties: {
                                    errorType: { type: Type.STRING, description: "The type of error, either 'spelling' or 'grammar'." },
                                    incorrectPhrase: { type: Type.STRING, description: "The incorrect word or phrase as it appears on the page." },
                                    suggestedPhrase: { type: Type.STRING, description: "The suggested correction." },
                                    explanation: { type: Type.STRING, description: "A brief explanation of the error." },
                                    boundingBox: {
                                        type: Type.OBJECT,
                                        description: "The normalized coordinates of the error on the page (0-1).",
                                        properties: {
                                            x: { type: Type.NUMBER, description: "Normalized horizontal position from left." },
                                            y: { type: Type.NUMBER, description: "Normalized vertical position from top." },
                                            width: { type: Type.NUMBER, description: "Normalized width." },
                                            height: { type: Type.NUMBER, description: "Normalized height." }
                                        },
                                        required: ["x", "y", "width", "height"]
                                    }
                                },
                                required: ["errorType", "incorrectPhrase", "suggestedPhrase", "explanation", "boundingBox"]
                            }
                        }
                    },
                    required: ["errors"]
                }
            }
        });
        
        const jsonString = response.text.trim();
        const result = JSON.parse(jsonString);
        return {
            errors: result.errors || [],
        };

    } catch (error) {
        console.error("Error calling Gemini API for image proofreading:", error);
        throw new Error("Failed to get analysis from AI model for the image. The response may be invalid or the model may have refused to answer.");
    }
};
