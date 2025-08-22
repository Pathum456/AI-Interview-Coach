// This file contains the JavaScript code for the AI Interview Coach project.

$(document).ready(function() {
    let questions = [];
    let currentCategory = "";
    let currentQuestionIndex = 0;
    let currentQuestion = "";
    
    // Update progress bar.
    function updateProgress() {
        const totalQuestions = questions.length;
        let progressPercent = totalQuestions ? (currentQuestionIndex / totalQuestions) * 100 : 0;
        $("#progressBar").css("width", progressPercent + "%").attr("aria-valuenow", progressPercent);
    }
    
    // Animate coach.
    function animateCoach() {
        anime({
            targets: '#coach',
            translateY: [0, -20, 0],
            duration: 1000,
            easing: 'easeInOutSine'
        });
    }
    
    // Coach speak function.
    function coachSpeak(message) {
        if ('speechSynthesis' in window) {
            const utterance = new SpeechSynthesisUtterance(message);
            speechSynthesis.speak(utterance);
        }
        $("#coach-bubble").text(message);
        anime({
            targets: '#coach-bubble',
            opacity: [0, 1],
            duration: 800,
            easing: 'linear'
        });
        setTimeout(function() {
            $("#chatWindow").append('<div class="chat-message coach-msg alert alert-secondary" style="font-size:16px; color:#333;">' + message + '</div>');
            $("#coach-bubble").css("opacity", 0);
            animateCoach();
            $("#chatWindow").animate({ scrollTop: $("#chatWindow")[0].scrollHeight }, 500);
            updateProgress();
        }, 800);
    }
    
    // Ask next question.
    function askQuestion() {
        if (currentQuestionIndex < questions.length) {
            $("#coach-bubble").text("Coach is typing...").css("opacity", 1);
            setTimeout(function() {
                currentQuestion = questions[currentQuestionIndex];
                coachSpeak(currentQuestion);
                currentQuestionIndex++;
            }, 1000);
        } else {
            coachSpeak("You've answered all questions in this category!");
            updateProgress();
        }
    }
    
    // Populate category buttons dynamically.
    function loadCategories() {
        $.getJSON('http://127.0.0.1:5000/get_categories', function(data) {
            const categories = data.categories;
            const container = $("#category-buttons");
            container.empty();
            categories.forEach(function(cat) {
                container.append('<button type="button" class="btn btn-outline-primary category-btn" data-category="' + cat + '">' + cat + '</button>');
            });
            // Bind click event.
            $(".category-btn").click(function() {
                currentCategory = $(this).data("category");
                currentQuestionIndex = 0;
                questions = [];
                $("#chatWindow").empty();
                $("#progressBar").css("width", "0%");
                $(".coach-container").fadeIn();
                $("#startBtn").prop("disabled", false);
            });
        });
    }
    
    // Function to open user's camera.
    function openCamera() {
        const videoElement = document.getElementById("userCamera");
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
            navigator.mediaDevices.getUserMedia({ video: true })
                .then(function(stream) {
                    videoElement.srcObject = stream;
                })
                .catch(function(err) {
                    console.error("Error accessing camera: ", err);
                });
        } else {
            alert("Camera access is not supported by your browser.");
        }
    }
    
    // Function to capture current frame from video and send for cheating detection.
    function sendFrameForEvaluation() {
        const video = document.getElementById("userCamera");
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
            const canvas = document.createElement("canvas");
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const frameData = canvas.toDataURL("image/jpeg");
            
            $.ajax({
                url: 'http://127.0.0.1:5000/check_cheating',
                type: 'POST',
                contentType: 'application/json',
                data: JSON.stringify({ image: frameData }),
                success: function(response) {
                    if (response.cheating) {
                        alert("Cheating detected! Confidence: " + response.confidence);
                    }
                },
                error: function(err) {
                    console.error("Error checking cheating: ", err);
                }
            });
        }
    }

    // Start periodic frame capture (e.g., every 5 seconds) after camera is active.
    let frameCaptureInterval;
    function startFrameCapture() {
        // Capture every 5 seconds (5000 ms); adjust as needed
        frameCaptureInterval = setInterval(sendFrameForEvaluation, 5000);
    }

    // Stop frame capture.
    function stopFrameCapture() {
        if (frameCaptureInterval) {
            clearInterval(frameCaptureInterval);
        }
    }
    
    // Start Interview: fetch questions and open camera.
    $("#startBtn").click(function() {
        if (!currentCategory) {
            alert("Please select a category before starting the interview.");
        } else {
            // Open camera.
            openCamera();
            // Start periodic cheating evaluation from camera frames.
            startFrameCapture();
            $.getJSON('http://127.0.0.1:5000/get_questions', { category: currentCategory }, function(data) {
                questions = data.questions;
                const greeting = "Welcome to your interview in " + currentCategory + "! Let's get started.";
                $("#chatWindow").append('<div class="chat-message coach-msg alert alert-secondary" style="font-size:16px; color:#333;">' + greeting + '</div>');
                if ('speechSynthesis' in window) {
                    const utterance = new SpeechSynthesisUtterance(greeting);
                    speechSynthesis.speak(utterance);
                }
                $("#chatWindow").animate({scrollTop: $("#chatWindow")[0].scrollHeight}, 500);
                $("#startBtn").prop("disabled", true);
                setTimeout(askQuestion, 1500);
            });
        }
    });
    
    // Handle answer submission.
    $("#sendBtn").click(function() {
        let answer = $("#userInput").val().trim();
        if (answer) {
            $("#chatWindow").append('<div class="chat-message user-msg alert alert-info">' + answer + '</div>');
            $("#userInput").val("");
            $("#chatWindow").animate({scrollTop: $("#chatWindow")[0].scrollHeight}, 500);
            $.ajax({
                url: 'http://127.0.0.1:5000/evaluate',
                type: 'POST',
                contentType: 'application/json',
                data: JSON.stringify({ question: currentQuestion, answer: answer }),
                success: function(response) {
                    alert("Final Confidential Score: " + response.score);
                    setTimeout(askQuestion, 1500);
                }
            });
        }
    });
    
    // Setup voice input.
    let recognition;
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        recognition = new SpeechRecognition();
        recognition.lang = 'en-US';
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        recognition.onresult = function(event) {
            let transcript = event.results[0][0].transcript;
            $("#chatWindow").append('<div class="chat-message user-msg alert alert-info">' + transcript + '</div>');
            $("#chatWindow").animate({scrollTop: $("#chatWindow")[0].scrollHeight}, 500);
            $.ajax({
                url: 'http://127.0.0.1:5000/evaluate',
                type: 'POST',
                contentType: 'application/json',
                data: JSON.stringify({ question: currentQuestion, answer: transcript }),
                success: function(response) {
                    alert("Final Confidential Score: " + response.score);
                    setTimeout(askQuestion, 1500);
                }
            });
        };
        recognition.onerror = function(event) {
            console.error("Speech recognition error:", event);
        };
    } else {
        $("#voiceBtn").prop('disabled', true).text("Voice Unavailable");
    }
    
    $("#voiceBtn").click(function() {
        if (recognition) {
            recognition.start();
        }
    });
    
    // Animate newly inserted messages.
    $("#chatWindow").on('DOMNodeInserted', function(e) {
        anime({
            targets: e.target,
            translateX: [-50, 0],
            opacity: [0, 1],
            duration: 600,
            easing: 'easeOutQuad'
        });
    });
    
    loadCategories();
});