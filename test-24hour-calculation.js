// Test script to validate 24-hour calculation
function test24HourCalculation() {
  console.log('=== Testing 24-Hour Calculation ===\n');
  
  const now = new Date();
  const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  
  console.log(`Current time: ${now.toISOString()}`);
  console.log(`24 hours ago: ${last24Hours.toISOString()}`);
  
  // Calculate the difference
  const diffMs = now.getTime() - last24Hours.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);
  
  console.log(`\nDifference: ${diffMs} milliseconds`);
  console.log(`Difference: ${diffHours} hours`);
  
  // Validate
  const expectedMs = 24 * 60 * 60 * 1000; // 86,400,000 ms
  const isCorrect = Math.abs(diffMs - expectedMs) < 1000; // Allow 1 second tolerance
  
  console.log(`\nExpected: ${expectedMs} milliseconds`);
  console.log(`Actual: ${diffMs} milliseconds`);
  console.log(`✅ Calculation is ${isCorrect ? 'CORRECT' : 'INCORRECT'}`);
  
  // Test edge cases
  console.log('\n=== Testing Edge Cases ===');
  
  // Test with specific dates
  const testDate = new Date('2025-10-21T14:26:35.231Z'); // Your order date
  const testLast24Hours = new Date(testDate.getTime() - 24 * 60 * 60 * 1000);
  
  console.log(`Test date: ${testDate.toISOString()}`);
  console.log(`24 hours before: ${testLast24Hours.toISOString()}`);
  
  // Test if your order would be included (created at 14:26, checking at ~19:00)
  const currentTime = new Date('2025-10-21T19:00:00.000Z');
  const checkLast24Hours = new Date(currentTime.getTime() - 24 * 60 * 60 * 1000);
  
  console.log(`\nIf checking at: ${currentTime.toISOString()}`);
  console.log(`Looking back to: ${checkLast24Hours.toISOString()}`);
  console.log(`Your order (${testDate.toISOString()}) would be included: ${testDate >= checkLast24Hours}`);
  
  // Test getTimeAgo calculation
  console.log('\n=== Testing getTimeAgo Logic ===');
  
  const orderTime = new Date('2025-10-21T14:26:35.231Z');
  const checkTime = new Date('2025-10-21T19:26:35.231Z'); // 5 hours later
  
  const diffMsTest = checkTime.getTime() - orderTime.getTime();
  const diffHoursTest = Math.floor(diffMsTest / (1000 * 60 * 60));
  
  console.log(`Order time: ${orderTime.toISOString()}`);
  console.log(`Check time: ${checkTime.toISOString()}`);
  console.log(`Difference: ${diffHoursTest} hours`);
  console.log(`Expected result: "${diffHoursTest} hour${diffHoursTest > 1 ? 's' : ''} ago"`);
}

test24HourCalculation();