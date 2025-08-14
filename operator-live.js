// operator-live.js
const readline = require('readline');
const browserActions = require('./browser-actions');
const tools =require('./tools');
const config = require('./config');
const messageProcessor = require('./message-processor');
const database = require('./database');

module.exports = class LiveOperatorMode {
  constructor(browser, accountId, accountType) {
    this.browser = browser;
    this.accountId = accountId;
    this.accountType = accountType;
    this.rl = null;
    this.isProcessing = false;
    this.lastProcessedUrl = null;
    this.lastRemoteUserId = null;
  }

  /**
   * Generates and sends a message in the current chat.
   * @param {Hero} browser - The browser instance.
   * @param {object} userInfo - User info from the chat.
   * @param {Array} messages - Collected messages from the chat (can be empty).
   * @returns {Promise<boolean>} True if message was successfully sent.
   */
  async generateAndSendMessage(browser, userInfo, messages) {
    try {
      const messageHistoryForAI = messages.map(m => ({
        content: m.text,
        isIncoming: !m.isOutgoing,
        timestamp: m.timestamp
      }));

      tools.log('info', `Generating message for ${userInfo.userName || userInfo.userId}...`);
      const aiResponseObject = await messageProcessor.generateResponse(this.accountId, messageHistoryForAI, this.accountType);

      if (!aiResponseObject || typeof aiResponseObject.text !== 'string' || aiResponseObject.text.trim() === '') {
        tools.log('warn', 'AI did not generate a valid response or response text is empty.');
        return false;
      }

      let messageToSend = aiResponseObject.text;
      let confirmedSend = false;

      while(!confirmedSend) {
        const promptMessage = `Proposed message for ${userInfo.userName || userInfo.userId}:\n"${messageToSend}"\nSend? (y/n/edit/skip)`;
        const operatorDecision = await this.promptOperator(promptMessage, ['y', 'n', 'edit', 'skip']);

        switch (operatorDecision.toLowerCase()) {
          case 'y':
            confirmedSend = true;
            break;
          case 'n':
          case 'skip':
            tools.log('info', 'Message sending skipped by operator.');
            return false;
          case 'edit':
            const editedMessage = await this.promptOperator('Enter the edited message:');
            if (editedMessage.trim() !== '') {
              messageToSend = editedMessage;
            } else {
              tools.log('info', 'Edit cancelled or empty, using previous message draft.');
            }
            break;
          default:
            tools.log('warn', 'Invalid input. Please enter y, n, edit, or skip.');
        }
      }
      
      const sentSuccessfully = await browserActions.sendMessageUniversal(browser, messageToSend);
      
      if (sentSuccessfully) {
        tools.log('info', `Message sent to ${userInfo.userName || userInfo.userId}: "${messageToSend}"`);
        // Store the successfully sent message
        await database.storeMessages(this.accountId, userInfo.userId, userInfo.userName, [{
            text: messageToSend,
            isOutgoing: true,
            isIncoming: false,
            timestamp: new Date().toISOString(),
            // messageId: could be returned by sendMessageUniversal or generated if needed
        }], userInfo); // Assuming userInfo is useful context for storage
        return true;
      } else {
        tools.log('error', `Failed to send message to ${userInfo.userName || userInfo.userId}.`);
        return false;
      }

    } catch (error) {
      tools.log('error', 'Error in generateAndSendMessage', { error: error.message, stack: error.stack });
      return false;
    }
  }

  async promptOperator(query, validResponses = []) {
    return new Promise((resolve) => {
      if (!this.rl) {
        tools.log('error', 'Readline interface (rl) not initialized in promptOperator.');
        resolve(''); // Fallback
        return;
      }
      const promptText = `${query} ${validResponses.length > 0 ? '(' + validResponses.join('/') + ')' : ''}\n> `;
      this.rl.question(promptText, (answer) => {
        resolve(answer.trim());
      });
    });
  }

  _extractUserIdFromUrl(url) {
    if (!url) return null;
    const match = url.match(/badoo\.com\/(?:[a-z]{2}\/)?messages\/([^/?#]+)/); // More specific regex
    return match ? match[1] : null;
  }

  async run() {
    try {
      this.rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
      });
      tools.log('info', `Live Operator Mode started for account ${this.accountId}. Monitoring browser URL...`);

      this.isProcessing = false;
      this.lastProcessedUrl = null;
      this.lastRemoteUserId = null;

      while (true) {
        if (this.browser.isClosed) {
          tools.log('info', 'Browser is closed. Exiting Live Operator Mode.');
          break;
        }

        let currentUrl;
        try {
            currentUrl = await this.browser.document.location.href;
        } catch (e) {
            tools.log('warn', `Could not get current URL: ${e.message}. Browser might be transitioning or closed.`);
            await tools.sleep(config.OPERATOR_URL_CHECK_INTERVAL || config.URL_CHECK_INTERVAL || 2000);
            continue;
        }
        
        // tools.log('debug', `LiveOperatorMode: Current URL: ${currentUrl}`);
        if (!currentUrl) {
          await tools.sleep(config.OPERATOR_URL_CHECK_INTERVAL || config.URL_CHECK_INTERVAL || 2000);
          continue;
        }
        
        const initialRemoteUserId = this._extractUserIdFromUrl(currentUrl);
        const isConversationPage = !!initialRemoteUserId;

        // tools.log('debug', `LiveOperatorMode: isConversationPage: ${isConversationPage}, initialRemoteUserId: ${initialRemoteUserId}`);
        // tools.log('debug', `LiveOperatorMode: State - isProcessing: ${this.isProcessing}, lastProcessedUrl: "${this.lastProcessedUrl}", lastRemoteUserId: "${this.lastRemoteUserId}"`);

        if (isConversationPage && !this.isProcessing && 
            (currentUrl !== this.lastProcessedUrl || initialRemoteUserId !== this.lastRemoteUserId)) {
          
          this.isProcessing = true; 
          const processingUrl = currentUrl; 
          const processingUserId = initialRemoteUserId;

          tools.log('info', `LiveOperatorMode: Detected new/unprocessed conversation page with user ${processingUserId}. URL: ${processingUrl}. Prompting operator.`);
          
          const operatorAction = await this.promptOperator(
            `On conversation page with user ${processingUserId}. Press Enter to SCROLL & SCRAPE, 'skip' to ignore, 'exit' to quit script:`,
            ['skip', 'exit']
          );

          if (operatorAction.toLowerCase() === 'exit') {
            tools.log('info', 'Operator chose to exit script.');
            await this.browser.close();
            break; // Exit the while loop
          } else if (operatorAction.toLowerCase() === 'skip') {
            tools.log('info', `Operator chose to skip processing user ${processingUserId} at URL: ${processingUrl}.`);
            this.lastProcessedUrl = processingUrl;
            this.lastRemoteUserId = processingUserId;
          } else { // Operator pressed Enter (or typed something else not 'skip'/'exit')
            
            let verifiedUrlAfterPrompt;
            try {
                verifiedUrlAfterPrompt = await this.browser.document.location.href;
            } catch (e) {
                tools.log('error', `Failed to get URL after operator confirmation: ${e.message}. Skipping this interaction.`);
                this.lastProcessedUrl = processingUrl;
                this.lastRemoteUserId = processingUserId;
                this.isProcessing = false;
                await tools.sleep(config.OPERATOR_URL_CHECK_INTERVAL || config.URL_CHECK_INTERVAL || 2000);
                continue;
            }
            const verifiedRemoteUserIdAfterPrompt = this._extractUserIdFromUrl(verifiedUrlAfterPrompt);

            if (verifiedUrlAfterPrompt !== processingUrl || verifiedRemoteUserIdAfterPrompt !== processingUserId) {
              tools.log('warn', `Page changed after operator confirmation. ` +
                                `Original: user ${processingUserId} at ${processingUrl}. ` +
                                `Current: user ${verifiedRemoteUserIdAfterPrompt || 'N/A'} at ${verifiedUrlAfterPrompt}. ` +
                                `Skipping processing for original. New page will be evaluated.`);
              this.lastProcessedUrl = processingUrl; // Mark what operator saw as "attempted"
              this.lastRemoteUserId = processingUserId;
            } else {
              tools.log('info', `Operator confirmed for ${processingUserId}. Scrolling to load all messages...`);
              await browserActions.scrollToLoadAllMessagesInDialog(this.browser);
              tools.log('info', 'Message scrolling complete. Collecting messages...');
              
              const { userInfo, messages: collectedMessages } = await browserActions.collectMessages(this.browser);
              
              // Final check against the user ID we intended to process
              if (userInfo && collectedMessages && userInfo.userId === processingUserId) {
                tools.log('info', `Collected ${collectedMessages.length} messages from ${userInfo.userName || processingUserId}.`);
                
                const hasNewIncoming = collectedMessages.some(m => m.isIncoming);
                const lastMessageIsOutgoing = collectedMessages.length > 0 && collectedMessages[collectedMessages.length -1].isOutgoing;

                if (collectedMessages.length === 0 || hasNewIncoming || config.ALWAYS_RESPOND_IN_OPERATOR_MODE) {
                   if (collectedMessages.length > 0 && !hasNewIncoming && lastMessageIsOutgoing && !config.ALWAYS_RESPOND_IN_OPERATOR_MODE) {
                        tools.log('info', `Last message was outgoing and no new incoming from ${userInfo.userName || processingUserId}. Operator can manually choose to send.`);
                        const manualSend = await this.promptOperator(`Last message was outgoing. Send another message to ${userInfo.userName || processingUserId} anyway? (y/n)`, ['y','n']);
                        if (manualSend.toLowerCase() === 'y') {
                            await this.generateAndSendMessage(this.browser, userInfo, collectedMessages);
                        }
                   } else {
                       await this.generateAndSendMessage(this.browser, userInfo, collectedMessages);
                   }
                } else if (!hasNewIncoming) {
                    tools.log('info', `No new incoming messages from ${userInfo.userName || processingUserId}. Operator can manually choose to send a message.`);
                    const manualSend = await this.promptOperator(`No new incoming messages. Send a message to ${userInfo.userName || processingUserId} anyway? (y/n)`, ['y','n']);
                    if (manualSend.toLowerCase() === 'y') {
                        await this.generateAndSendMessage(this.browser, userInfo, collectedMessages);
                    }
                }
                
                // Store all collected messages (includes new incoming and any just sent by bot)
                if (collectedMessages.length > 0) {
                    await database.storeMessages(this.accountId, userInfo.userId, userInfo.userName, collectedMessages, userInfo);
                    tools.log('info', `Stored/updated ${collectedMessages.length} messages for conversation with ${userInfo.userName || processingUserId}.`);
                }

              } else {
                const currentActualUrl = userInfo ? userInfo.fullUrl : await this.browser.document.location.href;
                const currentActualUserId = userInfo ? userInfo.userId : this._extractUserIdFromUrl(currentActualUrl);
                tools.log('warn', `Could not collect messages, or user info mismatch after scroll/scrape. ` +
                                  `Expected user: ${processingUserId}. ` +
                                  `Got info for user: ${currentActualUserId || 'N/A'} from page ${currentActualUrl}. ` +
                                  `This implies page changed during scraping actions.`);
              }
              // Update last processed with the URL that was actually (or attempted to be) processed.
              this.lastProcessedUrl = verifiedUrlAfterPrompt; 
              this.lastRemoteUserId = verifiedRemoteUserIdAfterPrompt;
            }
          }
          this.isProcessing = false;
        }
        await tools.sleep(config.OPERATOR_URL_CHECK_INTERVAL || config.URL_CHECK_INTERVAL || 2000);
      }
    } catch (error) {
      tools.log('error', 'Error in LiveOperatorMode run loop:', { error: error.message, stack: error.stack });
    } finally {
      if (this.rl) {
        this.rl.close();
        tools.log('info', 'Readline interface closed.');
      }
    }
  }
} 