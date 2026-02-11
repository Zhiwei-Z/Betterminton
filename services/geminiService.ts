
import { GoogleGenAI, Type } from "@google/genai";
import { AnalysisResult } from "../types";
import { BADMINTON_FOLDER } from "../references";

export class GeminiService {
  private static getAI() {
    return new GoogleGenAI({ apiKey: process.env.API_KEY });
  }

  static async analyzeBadmintonVideo(
    videoBase64: string,
    description: string
  ): Promise<AnalysisResult> {
    const ai = this.getAI();
    
    // Prepare the 'folder' contents for the model to search
    const referenceFilesContext = BADMINTON_FOLDER.map(ref => 
      `FILE_ID: ${ref.id}\nTECHNIQUE: ${ref.title}\nCATEGORY: ${ref.category}\nGUIDANCE: ${ref.description}\n---`
    ).join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-3-pro-preview',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'video/mp4',
              data: videoBase64
            }
          },
          {
            text: `Act as an elite Badminton Technique Scout.
            
            USER INSTRUCTIONS: ${description}

            REFERENCE FOLDER CONTENT:
            ${referenceFilesContext}

            YOUR MISSION:
            1. Thoroughly analyze the player's movements in the provided video.
            2. Break down their Footwork, Arm Movement, and Body Rotation.
            3. Highlight specific timestamps for both "Good Form" and "Needs Improvement".
            4. SEARCH the "Reference Folder" above. Find the top 2 most relevant FILE_IDs that would help the player correct their biggest flaws or take their current technique to the next level.
            
            OUTPUT RULES:
            - Be critical but encouraging.
            - Only recommend FILE_IDs that exist in the folder.
            - Return the response in strictly valid JSON format.`
          }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallAssessment: { type: Type.STRING },
            footworkAnalysis: { type: Type.STRING },
            armMovementAnalysis: { type: Type.STRING },
            bodyRotationAnalysis: { type: Type.STRING },
            keyframes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  timestamp: { type: Type.NUMBER },
                  description: { type: Type.STRING },
                  type: { type: Type.STRING, enum: ['improvement', 'good', 'neutral'] }
                },
                required: ['timestamp', 'description', 'type']
              }
            },
            recommendedReferenceIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'FILE_IDs matched from the reference folder'
            }
          },
          required: ['overallAssessment', 'footworkAnalysis', 'armMovementAnalysis', 'bodyRotationAnalysis', 'keyframes', 'recommendedReferenceIds']
        }
      }
    });

    try {
      const text = response.text;
      if (!text) throw new Error("Empty response from AI");
      return JSON.parse(text) as AnalysisResult;
    } catch (e) {
      console.error("Analysis Parse Error:", e, response.text);
      throw new Error("Failed to process analysis results. The AI might have had trouble reading the video file.");
    }
  }
}
