URL: https://trickster138.github.io/vrdemo2/

Hardware: Apple Mac Studio M1 Max 32gb Unified Memory 24c GPU 512gb SSD

LLM: Qwen4-35B-A3B-Cloudroom-4bit - https://huggingface.co/davidondrej/Qwen4-35B-A3B-Cloudroom-GGUF

Prompt: Build a WebXR Experience for Meta Quest 3 — Futuristic Spaceship Apartment
Create a highly immersive, visually stunning Futuristic Spaceship Bedroom / Living Quarters using Three.js and WebXR, designed specifically for the Meta Quest 3 browser.
The experience should feel like stepping inside a real spaceship cabin floating deep in space. The environment should take strong visual inspiration from the attached reference image.
1. Core Concept — Luxury Spaceship Living Quarters
Design a cozy, futuristic bedroom inside a deep-space exploration vessel.
Imagine a combination of:
	•	A luxury sci-fi spaceship cabin.
	•	A futuristic spacecraft cockpit.
	•	A minimalist cyberpunk apartment.
	•	A comfortable bedroom with a spectacular view of the universe.
The room should feel intimate, atmospheric, cinematic, and believable rather than like a large empty game environment.
Important visual direction: Recreate the atmosphere and architectural language of the reference image. Prioritize dark metallic interiors, dramatic lighting, a huge panoramic space window, glowing computer interfaces, and a comfortable bed overlooking the galaxy.
2. Room Architecture and Environment
Panoramic Space Window — Main Focal Point
	•	A massive, curved or angular floor-to-ceiling panoramic observation window occupying most of one wall.
	•	Inspired by the large spacecraft viewport in the reference image.
	•	The window should dominate the room visually.
	•	Outside, display a beautiful animated deep-space environment featuring:
	◦	Thousands of glowing stars at varying distances.
	◦	A slowly drifting blue and purple nebula.
	◦	Distant galaxies and subtle cosmic clouds.
	◦	Occasional shooting stars.
	◦	A distant planet or moon.
	◦	Subtle parallax movement to create a convincing sense of depth.
	•	The space environment should move slowly and continuously.
	•	Add a subtle blue glow spilling from the window into the bedroom.
	•	Make the window feel like an enormous observation deck overlooking an endless universe.
Bedroom and Bed
	•	A large, low-profile futuristic platform bed positioned directly in front of or beside the panoramic window.
	•	Dark charcoal, navy, or deep blue bedding.
	•	Thick, soft-looking pillows and a slightly rumpled duvet.
	•	Integrated LED underglow beneath the bed frame.
	•	Soft blue and purple lighting underneath the platform.
	•	Minimalist futuristic headboard with integrated ambient lighting.
	•	The bed should feel luxurious, comfortable, and realistic.
The bed should be one of the dominant objects in the room, creating a strong contrast between the cozy interior and the enormous universe outside.
Spaceship Interior Architecture
Create a believable spacecraft interior with:
	•	Dark graphite metallic walls.
	•	Industrial sci-fi structural panels.
	•	Exposed ceiling beams and mechanical details.
	•	Subtle ventilation ducts and pipes.
	•	Metallic framing around the panoramic window.
	•	Small rivets, panel seams, and recessed details.
	•	Integrated lighting channels.
	•	Occasional red illuminated status indicators.
	•	A narrow ladder or vertical access structure near one side of the room, inspired by the reference image.
Avoid making the room look like a conventional house. It must unmistakably feel like an inhabited spaceship.
3. Cockpit-Inspired Computer and Display Area
Create a futuristic control station along one side of the room.
Include:
	•	Multiple glowing wall-mounted computer displays.
	•	Floating holographic-style interface panels.
	•	Cyan, blue, turquoise, and occasional red interface graphics.
	•	Minimal futuristic data visualizations.
	•	Animated scanning lines and subtle interface effects.
	•	Small illuminated control buttons.
	•	A compact workstation integrated into the wall.
Screens can be implemented using Three.js planes with emissive materials, CanvasTexture, or simple HTML-based textures.
The displays should look like actual spacecraft systems rather than generic floating rectangles.
Include subtle animations such as:
	•	Blinking status lights.
	•	Scrolling telemetry.
	•	Animated waveforms.
	•	Moving technical readouts.
	•	Pulsing system indicators.
4. Lighting and Atmosphere
Lighting is extremely important. Recreate the cinematic atmosphere of the reference image.
Colour Palette
	•	Deep navy blue.
	•	Midnight black.
	•	Dark graphite grey.
	•	Electric blue.
	•	Cyan.
	•	Deep purple.
	•	Subtle magenta.
	•	Small amounts of warm amber and red.
Lighting Design
	•	Blue LED strips integrated into ceiling beams.
	•	Purple and blue accent lighting along wall edges.
	•	Subtle lighting beneath the bed.
	•	Cool light emitted from the panoramic window.
	•	Warm, dim ambient lighting to make the bedroom feel comfortable.
	•	Red illumination from spacecraft control panels.
	•	Soft reflections across metallic surfaces.
Atmospheric Effects
	•	Very subtle volumetric-style haze or fog.
	•	Gentle environmental glow.
	•	Bloom-like visual effects, where performant.
	•	Subtle light pulsing and breathing animations.
	•	Dynamic ambient lighting from the exterior space environment.
The room should feel dark, cinematic, and atmospheric, but never so dark that important objects become invisible.
5. Floor and Materials
	•	Dark metallic or polished graphite flooring.
	•	Subtle reflective properties.
	•	Thin illuminated blue floor-edge strips.
	•	Minimal geometric grid patterns.
	•	Realistic metallic wall materials.
	•	Slightly rough surfaces to avoid an overly plastic appearance.
	•	Soft reflections from nearby displays and LED strips.
Use appropriate Three.js materials, balancing visual quality with Quest 3 performance.
6. Interactive WebXR Features
The experience must be designed for Meta Quest 3 VR.
VR Support
	•	Use Three.js WebXR.
	•	Enable VR using renderer.xr.enabled = true.
	•	Support 6DOF headset tracking.
	•	Support both Quest Touch controllers.
	•	Provide a visible VR entry button.
	•	Maintain a comfortable, immersive 1:1 room scale.
Controller Interaction
Implement controller raycasting so users can point at and interact with objects.
Interactive objects should provide subtle visual feedback when targeted.
Possible interactions:
Lighting Control Panel
	•	Toggle bedroom lights on and off.
	•	Change between blue, purple, and warm ambient lighting.
	•	Adjust overall interior brightness.
Window Controls
	•	Adjust the brightness of the panoramic window.
	•	Toggle between different exterior space lighting moods.
	•	Optionally switch between different nebula or planetary views.
Computer Displays
	•	Activate and deactivate selected displays.
	•	Interact with simple spacecraft control interfaces.
Additional Interactions
	•	Touch or point at selected controls.
	•	Buttons should have subtle animations when pressed.
	•	Use glowing outlines or colour changes to communicate interaction.
7. Locomotion and Movement
	•	Allow natural head movement and looking around.
	•	Support full room-scale movement using the Quest 3's 6DOF tracking.
	•	Optionally implement comfortable thumbstick locomotion.
	•	Alternatively, use teleportation to move between designated positions.
	•	Prevent users from walking through major furniture or walls where practical.
	•	Keep movement smooth and comfortable.
8. Sound and Immersion
If possible, add subtle ambient audio:
	•	Low spaceship engine hum.
	•	Soft ventilation sounds.
	•	Gentle electronic machinery ambience.
	•	Occasional subtle computer interface sounds.
	•	Very faint atmospheric background audio.
Audio should be immersive but understated.
9. Visual Quality and Rendering
The environment should look polished and cinematic.
Prioritize:
	•	Strong environmental composition.
	•	High-quality lighting.
	•	Detailed architectural geometry.
	•	Realistic material properties.
	•	Emissive materials for illuminated objects.
	•	Subtle animations.
	•	A convincing sense of depth outside the window.
Use procedural geometry and textures where appropriate.
Avoid:
	•	Plain primitive-looking rooms.
	•	Bright white interiors.
	•	Excessively colourful neon everywhere.
	•	Cluttered furniture.
	•	Generic sci-fi corridors.
	•	Flat, lifeless star backgrounds.
	•	Oversized interfaces that dominate the environment.
The result should look like a premium sci-fi environment rather than a basic Three.js demo.
10. Technical Requirements
Technology:
	•	Three.js.
	•	WebXR.
	•	WebGL.
	•	JavaScript.
	•	CDN imports.
Implementation:
	•	renderer.xr.enabled = true.
	•	Use WebXR-compatible rendering.
	•	Render Quest Touch controller models or suitable controller representations.
	•	Implement controller raycasting and interaction.
	•	Use efficient geometry and instancing for large numbers of stars.
	•	Use procedural shaders or CanvasTexture for animated displays and starfields where appropriate.
	•	Implement efficient lighting and shadows.
	•	Use mobile VR-friendly rendering techniques.
Performance:
	•	Optimized specifically for Meta Quest 3 standalone browser.
	•	Target a stable 72–90 FPS where achievable.
	•	Avoid excessive real-time dynamic lights and expensive post-processing.
	•	Use baked or simulated lighting effects where appropriate.
	•	Minimize draw calls.
	•	Use instanced meshes for repeated geometry.
	•	Ensure all effects work within WebXR rendering.
Project Structure:
	•	Prefer a single index.html file for easy testing.
	•	Alternatively, use a minimal structure with index.html and main.js.
	•	No npm installation or build process.
	•	Use CDN imports for all required dependencies.
	•	Include clear comments explaining important sections.
11. Overall Art Direction
Visual reference: The attached spaceship bedroom image.
The desired aesthetic is:
	•	Dark futuristic spacecraft architecture.
	•	Cinematic deep-space observation window.
	•	Luxurious, comfortable sleeping quarters.
	•	Blue and purple ambient lighting.
	•	Glowing spacecraft control displays.
	•	Industrial metallic detailing.
	•	Immersive cosmic atmosphere.
Think:
Blade Runner 2049 meets a luxury NASA spacecraft meets a futuristic cyberpunk apartment.
The room should feel like a personal sanctuary aboard a long-distance interstellar exploration vessel.
12. Final Objective
Build a fully navigable, interactive WebXR spaceship bedroom that feels like a real place.
When someone puts on their Meta Quest 3 headset, they should feel as though they have woken up inside a futuristic spaceship, with an enormous galaxy visible through the observation window, glowing spacecraft systems surrounding them, and a comfortable bed in the foreground.
The most important priorities are:
	1	A spectacular panoramic animated space window.
	2	A realistic, cozy futuristic bedroom with a detailed bed.
	3	Cinematic blue and purple lighting.
	4	Detailed spaceship architecture and glowing control panels.
	5	Fully functional Meta Quest 3 VR interaction.
	6	Excellent standalone headset performance.
Build the actual working experience, not just a visual mockup. All major visual elements and interactive controls should be implemented and functional.
